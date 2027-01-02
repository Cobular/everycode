// SPDX-License-Identifier: AGPL-3.0-or-later

#include "Image.hpp"

namespace jackalope {

namespace {

constexpr int kBlock = 8;
/// Blocks with less contrast than this hold no edge. Raised in noisy images.
constexpr int kMinContrast = 24;
constexpr int kMaxMinContrast = 100;

/// Standard deviation of the image's noise: the median response to a filter that ignores
/// gradients (Immerkaer's), over a sparse sample so that edges and texture do not count.
float EstimateNoise(const uint8_t* pixels, int width, int height, int stride) {
  int histogram[256] = {};
  int count = 0;
  for (int y = 4; y < height - 4; y += 7) {
    const uint8_t* b = pixels + static_cast<ptrdiff_t>(y) * stride;
    const uint8_t* a = b - stride;
    const uint8_t* c = b + stride;
    for (int x = 4; x < width - 4; x += 9, ++count) {
      const int response = a[x - 1] - 2 * a[x] + a[x + 1] - 2 * (b[x - 1] - 2 * b[x] + b[x + 1]) + c[x - 1] - 2 * c[x] + c[x + 1];
      ++histogram[Min(Abs(response) / 2, 255)];
    }
  }
  int median = 0;
  for (int seen = histogram[0]; seen * 2 < count && median < 255; seen += histogram[++median]) {
  }
  return static_cast<float>(2 * median) / (0.6745f * 6);
}

/// Black point per block: halfway between the darkest and lightest pixel, averaged over the
/// blocks with an edge in them among the 5x5 around it. Blocks far from any edge hold nothing
/// to read and count as light.
const uint8_t* ComputeBlackPoints(Arena& arena, const uint8_t* pixels, int width, int height, int stride,
                                  int columns, int rows, int minContrast) {
  // Sum and number of the blocks with an edge, as two 16-bit halves of one integer.
  uint32_t* raw = arena.Array<uint32_t>(columns * rows);
  uint8_t* smooth = arena.Array<uint8_t>(columns * rows);
  for (int by = 0; by < rows; ++by) {
    const uint8_t* top = pixels + static_cast<ptrdiff_t>(Min(by * kBlock, height - kBlock)) * stride;
    for (int bx = 0; bx < columns; ++bx) {
      const uint8_t* p = top + Min(bx * kBlock, width - kBlock);
      uint8_t lo[kBlock];
      uint8_t hi[kBlock];
      for (int x = 0; x < kBlock; ++x) lo[x] = hi[x] = p[x];
      for (int y = 1; y < kBlock; ++y) {
        const uint8_t* row = p + static_cast<ptrdiff_t>(y) * stride;
        for (int x = 0; x < kBlock; ++x) {
          lo[x] = Min(lo[x], row[x]);
          hi[x] = Max(hi[x], row[x]);
        }
      }
      int min = 255;
      int max = 0;
      for (int x = 0; x < kBlock; ++x) {
        min = Min<int>(min, lo[x]);
        max = Max<int>(max, hi[x]);
      }
      const int at = by * columns + bx;
      raw[at] = max - min <= minContrast ? 0 : static_cast<uint32_t>((min + max) / 2) | (1u << 16);
      smooth[at] = static_cast<uint8_t>(min / 2);
    }
  }

  // 5x5 box filter, one direction at a time.
  uint32_t* across = arena.Array<uint32_t>(columns * rows);
  for (int y = 0; y < rows; ++y) {
    const uint32_t* in = raw + y * columns;
    for (int x = 0; x < columns; ++x) {
      uint32_t sum = 0;
      for (int i = Max(0, x - 2); i <= Min(columns - 1, x + 2); ++i) sum += in[i];
      across[y * columns + x] = sum;
    }
  }
  for (int y = 0; y < rows; ++y) {
    for (int x = 0; x < columns; ++x) {
      uint32_t sum = 0;
      for (int i = Max(0, y - 2); i <= Min(rows - 1, y + 2); ++i) sum += across[i * columns + x];
      const uint32_t count = sum >> 16;
      if (count > 0) smooth[y * columns + x] = static_cast<uint8_t>((sum & 0xFFFF) / count);
    }
  }
  return smooth;
}

/// One colour change per entry: run i covers [edges[i], edges[i + 1]). Runs alternate in
/// colour and the first one is light (and may be empty).
int FindEdges(const uint8_t* row, const uint8_t* blackPoints, int width, uint8_t* dark, int* edges) {
  int x = 0;
  for (; x + kBlock <= width; x += kBlock) {
    const uint8_t black = blackPoints[x / kBlock];
    for (int i = 0; i < kBlock; ++i) dark[x + i] = row[x + i] <= black;
  }
  for (; x < width; ++x) dark[x] = row[x] <= blackPoints[x / kBlock];

  int count = 0;
  edges[count++] = 0;
  uint64_t previous = 0;
  for (int base = 0; base < width; base += 64) {
    uint64_t bits = 0;
    for (int i = 0; i < 64; i += 8) {
      uint64_t eight;
      __builtin_memcpy(&eight, dark + base + i, 8);
      // Gathers the low bit of each byte into the top byte.
      bits |= ((eight * 0x0102040810204080ull) >> 56) << i;
    }
    uint64_t changes = bits ^ ((bits << 1) | previous);
    previous = bits >> 63;
    while (changes != 0) {
      const int at = base + __builtin_ctzll(changes);
      changes &= changes - 1;
      if (at >= width) break;
      edges[count++] = at;
    }
  }
  edges[count] = width;
  return count;
}

/// A shape while it is being collected. Shapes that turn out to touch are merged.
struct Shape {
  int parent;
  int x0, y0, x1, y1;
  bool dark;
  float area;
  // Sums are kept relative to the shape's first pixel, so floats stay exact enough.
  double sx, sy, sxx, syy, sxy;
};

int Root(Shape* shapes, int i) {
  while (shapes[i].parent != i) {
    shapes[i].parent = shapes[shapes[i].parent].parent;
    i = shapes[i].parent;
  }
  return i;
}

int Merge(Shape* shapes, int a, int b) {
  if (a == b) return a;
  if (b < a) Swap(a, b);
  Shape& s = shapes[a];
  const Shape& t = shapes[b];
  s.x0 = Min(s.x0, t.x0);
  s.y0 = Min(s.y0, t.y0);
  s.x1 = Max(s.x1, t.x1);
  s.y1 = Max(s.y1, t.y1);
  s.area += t.area;
  s.sx += t.sx;
  s.sy += t.sy;
  s.sxx += t.sxx;
  s.syy += t.syy;
  s.sxy += t.sxy;
  shapes[b].parent = a;
  return a;
}

/// Blobs larger than this (px) at one level are left to the next, smaller one.
constexpr int kMaxExtent = 360;

bool ToBlob(const Shape& s, Blob& blob) {
  if (s.area < 4 || s.x1 - s.x0 > kMaxExtent || s.y1 - s.y0 > kMaxExtent) return false;
  const double n = s.area;
  const double cx = s.sx / n;
  const double cy = s.sy / n;
  // 1/12 is the variance of a pixel, so a w x h rectangle has variances w*w/12 and h*h/12.
  const float xx = static_cast<float>(s.sxx / n - cx * cx) + 1.0f / 12;
  const float yy = static_cast<float>(s.syy / n - cy * cy) + 1.0f / 12;
  const float xy = static_cast<float>(s.sxy / n - cx * cy);
  const float mean = (xx + yy) / 2;
  const float spread = Sqrt((xx - yy) * (xx - yy) / 4 + xy * xy);
  blob.center = {static_cast<float>(cx), static_cast<float>(cy)};
  blob.area = s.area;
  blob.length = Sqrt(12 * (mean + spread));
  blob.width = Sqrt(12 * Max(mean - spread, 1.0f / 12));
  blob.solidity = s.area / (blob.length * blob.width);
  PointF axis = xx >= yy ? PointF{xx - yy + 2 * spread, 2 * xy} : PointF{2 * xy, yy - xx + 2 * spread};
  const float norm = Length(axis);
  blob.axis = norm > 0 ? axis * (1 / norm) : PointF{1, 0};
  return blob.solidity > 0.25f;
}

} // namespace

BlobIndex::BlobIndex(Arena& arena, const Vec<Blob>& blobs, int width, int height)
    : count_(blobs.size()), columns_(width / 16 + 1), rows_(height / 16 + 1) {
  const int cells = columns_ * rows_;
  starts_ = arena.Array<int>(cells + 2);
  for (int i = 0; i < cells + 2; ++i) starts_[i] = 0;
  auto cellOf = [&](const Blob& b) {
    return static_cast<int>(b.center.y * kInverseCell) * columns_ + static_cast<int>(b.center.x * kInverseCell);
  };
  for (const Blob& b : blobs) ++starts_[cellOf(b) + 2];
  for (int i = 2; i < cells + 2; ++i) starts_[i] += starts_[i - 1];
  blobs_ = arena.Array<Blob>(count_);
  for (const Blob& b : blobs) blobs_[starts_[cellOf(b) + 1]++] = b;
}

Level MakeLevel(Arena& arena, const uint8_t* pixels, int width, int height, int stride, float scale) {
  Level level;
  level.pixels = pixels;
  level.width = width;
  level.height = height;
  level.stride = stride;
  level.scale = scale;
  level.blockColumns = (width + kBlock - 1) / kBlock;
  level.noise = EstimateNoise(pixels, width, height, stride);
  const int minContrast = Clamp(static_cast<int>(6.5f * level.noise), kMinContrast, kMaxMinContrast);
  level.blackPoints = ComputeBlackPoints(arena, pixels, width, height, stride, level.blockColumns,
                                         (height + kBlock - 1) / kBlock, minContrast);
  return level;
}

Level Halve(Arena& arena, const Level& level) {
  const int width = level.width / 2;
  const int height = level.height / 2;
  uint8_t* half = arena.Array<uint8_t>(width * height);
  for (int y = 0; y < height; ++y) {
    const uint8_t* a = level.pixels + static_cast<ptrdiff_t>(2 * y) * level.stride;
    const uint8_t* b = a + level.stride;
    uint8_t* out = half + static_cast<ptrdiff_t>(y) * width;
    for (int x = 0; x < width; ++x) {
      out[x] = static_cast<uint8_t>((a[2 * x] + a[2 * x + 1] + b[2 * x] + b[2 * x + 1] + 2) >> 2);
    }
  }
  return MakeLevel(arena, half, width, height, width, level.scale * 2);
}

void FindBlobs(Arena& arena, const Level& level, Vec<Blob>& dark, Vec<Blob>* light) {
  const int width = level.width;
  const int padded = ((width + 63) & ~63) + 8;
  uint8_t* row = arena.Array<uint8_t>(padded);
  __builtin_memset(row, 0, static_cast<size_t>(padded));
  int* edges = arena.Array<int>(width + 2);
  int* previousEdges = arena.Array<int>(width + 2);
  int* ids = arena.Array<int>(width + 2);
  int* previousIds = arena.Array<int>(width + 2);
  int previousCount = 0;
  Vec<Shape> shapes(arena, 4096);
  // Runs alternate light, dark, light...: odd ones are dark.
  const int step = light != nullptr ? 1 : 2;

  for (int y = 0; y < level.height; ++y) {
    const int count = FindEdges(level.pixels + static_cast<ptrdiff_t>(y) * level.stride,
                                level.blackPoints + (y / kBlock) * level.blockColumns, width, row, edges);
    int above = 0;
    for (int i = step == 2 ? 1 : 0; i < count; i += step) {
      const int x0 = edges[i];
      const int x1 = edges[i + 1];
      if (x0 == x1) {
        ids[i] = -1;
        continue;
      }
      while (above < previousCount && previousEdges[above + 1] <= x0) ++above;
      int id = -1;
      for (int j = above + ((above ^ i) & 1); j < previousCount && previousEdges[j] < x1; j += 2) {
        if (previousEdges[j + 1] <= x0 || previousIds[j] < 0) continue;
        const int other = Root(shapes.data(), previousIds[j]);
        id = id < 0 ? other : Merge(shapes.data(), id, other);
      }
      if (id < 0) {
        id = shapes.size();
        shapes.push({id, x0, y, x1, y + 1, (i & 1) != 0, 0, 0, 0, 0, 0, 0});
      }
      ids[i] = id;
      Shape& s = shapes[id];
      s.x0 = Min(s.x0, x0);
      s.x1 = Max(s.x1, x1);
      s.y1 = y + 1;
      // Sums over the run's pixel centres, in closed form.
      const double n = x1 - x0;
      const double cx = (x0 + x1) * 0.5;
      const double cy = y + 0.5;
      const double sx = n * cx;
      s.area += static_cast<float>(n);
      s.sx += sx;
      s.sy += n * cy;
      s.sxx += sx * cx + n * (n * n - 1) / 12;
      s.syy += n * cy * cy;
      s.sxy += sx * cy;
    }
    Swap(edges, previousEdges);
    Swap(ids, previousIds);
    previousCount = count;
  }

  for (int i = 0; i < shapes.size(); ++i) {
    const Shape& s = shapes[i];
    Blob blob;
    if (s.parent != i || !ToBlob(s, blob)) continue;
    (s.dark ? dark : *light).push(blob);
  }
}

namespace {

/// Marks local extremes of the middle row: v is beyond all eight neighbours and the black
/// point. Equal neighbours count once, for the first of them.
void MarkSpots(const uint8_t* above, const uint8_t* row, const uint8_t* below, const uint8_t* black, int width,
               uint8_t* darkMarks, uint8_t* lightMarks) {
  for (int x = 1; x < width - 1; ++x) {
    const uint8_t v = row[x];
    darkMarks[x] = (v < above[x - 1]) & (v < above[x]) & (v < above[x + 1]) & (v < row[x - 1]) & (v <= row[x + 1]) &
                   (v <= below[x - 1]) & (v <= below[x]) & (v <= below[x + 1]) & (v < black[x]);
  }
  if (lightMarks == nullptr) return;
  for (int x = 1; x < width - 1; ++x) {
    const uint8_t v = row[x];
    lightMarks[x] = (v > above[x - 1]) & (v > above[x]) & (v > above[x + 1]) & (v > row[x - 1]) & (v >= row[x + 1]) &
                    (v >= below[x - 1]) & (v >= below[x]) & (v >= below[x + 1]) & (v > black[x]);
  }
}

/// Position of a parabola's extreme through three equally spaced values, relative to the
/// middle one.
float Vertex(int a, int b, int c) {
  const int bend = a - 2 * b + c;
  return bend == 0 ? 0 : Clamp(0.5f * static_cast<float>(a - c) / static_cast<float>(bend), -0.5f, 0.5f);
}

} // namespace

void FindSpots(Arena& arena, const Level& level, Vec<Blob>& dark, Vec<Blob>* light) {
  const int w = level.width;
  const int h = level.height;
  if (w < 16 || h < 16) return;
  // The image smoothed by [1 2 1] both ways.
  uint8_t* smooth = arena.Array<uint8_t>(w * h);
  const int padded = (w + 15) & ~7;
  uint16_t* sums = arena.Array<uint16_t>(padded);
  uint8_t* black = arena.Array<uint8_t>(padded);
  uint8_t* marks[2] = {arena.Array<uint8_t>(padded), light != nullptr ? arena.Array<uint8_t>(padded) : nullptr};
  for (uint8_t* m : marks) {
    if (m != nullptr) __builtin_memset(m, 0, static_cast<size_t>(padded));
  }
  for (int y = 0; y < h; ++y) {
    const uint8_t* b = level.pixels + static_cast<ptrdiff_t>(y) * level.stride;
    const uint8_t* a = y > 0 ? b - level.stride : b;
    const uint8_t* c = y + 1 < h ? b + level.stride : b;
    uint8_t* out = smooth + static_cast<ptrdiff_t>(y) * w;
    for (int x = 0; x < w; ++x) sums[x] = static_cast<uint16_t>(a[x] + 2 * b[x] + c[x]);
    for (int x = 1; x < w - 1; ++x) {
      out[x] = static_cast<uint8_t>((sums[x - 1] + 2 * sums[x] + sums[x + 1] + 8) >> 4);
    }
    out[0] = b[0];
    out[w - 1] = b[w - 1];
  }
  // What noise alone can put between a smoothed extreme and the pixels around it.
  const int floor = Max(10, static_cast<int>(2.1f * level.noise));
  constexpr int kEdge = 3;
  for (int y = kEdge; y < h - kEdge; ++y) {
    const uint8_t* row = smooth + static_cast<ptrdiff_t>(y) * w;
    if (y == kEdge || y % kBlock == 0) {
      const uint8_t* points = level.blackPoints + (y / kBlock) * level.blockColumns;
      for (int x = 0; x < w; ++x) black[x] = points[x / kBlock];
    }
    MarkSpots(row - w, row, row + w, black, w, marks[0], marks[1]);
    for (int k = 0; k < 2; ++k) {
      if (marks[k] == nullptr) continue;
      const int sign = k == 0 ? 1 : -1;
      for (int base = 0; base < w; base += 8) {
        uint64_t eight;
        __builtin_memcpy(&eight, marks[k] + base, 8);
        while (eight != 0) {
          const int x = base + __builtin_ctzll(eight) / 8;
          eight &= eight - 1;
          if (x < kEdge || x >= w - kEdge) continue;
          const uint8_t* p = row + x;
          const int v = p[0] * sign;
          // Nothing stronger within two pixels: noise can put several extremes in one dot.
          const int near[12] = {p[-2],         p[2],         p[-2 * w],     p[2 * w],     p[-2 - w],     p[2 - w],
                                p[-2 + w],     p[2 + w],     p[-1 - 2 * w], p[1 - 2 * w], p[-1 + 2 * w], p[1 + 2 * w]};
          bool strongest = true;
          for (const int n : near) strongest = strongest && n * sign >= v;
          if (!strongest) continue;
          // And it must stand out from what is three pixels away.
          const int ring[8] = {p[-3], p[3], p[-3 * w], p[3 * w], p[-2 - 2 * w], p[2 - 2 * w], p[-2 + 2 * w], p[2 + 2 * w]};
          int contrast = 0;
          for (const int r : ring) contrast = Max(contrast, r * sign - v);
          if (contrast < floor || contrast * 3 < Abs(black[x] - p[0])) continue;
          Blob spot{};
          spot.center = {static_cast<float>(x) + 0.5f + Vertex(p[-1], p[0], p[1]),
                         static_cast<float>(y) + 0.5f + Vertex(p[-w], p[0], p[w])};
          spot.area = kSpotSize * kSpotSize;
          spot.length = spot.width = kSpotSize;
          spot.axis = {1, 0};
          spot.solidity = 1;
          (k == 0 ? dark : *light).push(spot);
        }
      }
    }
  }
}

} // namespace jackalope
