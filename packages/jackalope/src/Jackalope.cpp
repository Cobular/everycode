// SPDX-License-Identifier: AGPL-3.0-or-later

#include "Detail.hpp"

namespace jackalope {

namespace {

/// Whether `p` is inside the convex quad `q` (corners in order, either direction).
bool Inside(const PointF q[4], PointF p) {
  int positive = 0;
  for (int i = 0; i < 4; ++i) positive += Cross(q[(i + 1) & 3] - q[i], p - q[i]) > 0 ? 1 : 0;
  return positive == 0 || positive == 4;
}

bool SameBytes(const Symbol& a, const Symbol& b) {
  if (a.numBytes != b.numBytes) return false;
  for (int i = 0; i < a.numBytes; ++i) {
    if (a.bytes[i] != b.bytes[i]) return false;
  }
  return true;
}

/// Solves the n x n system in place. `a` has n rows of n + 1 values.
template <int n>
bool Solve(double a[n][n + 1]) {
  for (int c = 0; c < n; ++c) {
    int pivot = c;
    for (int r = c + 1; r < n; ++r) {
      if (Abs(a[r][c]) > Abs(a[pivot][c])) pivot = r;
    }
    if (Abs(a[pivot][c]) < 1e-9) return false;
    if (pivot != c) {
      for (int k = c; k <= n; ++k) Swap(a[c][k], a[pivot][k]);
    }
    for (int r = 0; r < n; ++r) {
      if (r == c) continue;
      const double factor = a[r][c] / a[c][c];
      if (factor == 0) continue;
      for (int k = c; k <= n; ++k) a[r][k] -= factor * a[c][k];
    }
  }
  for (int i = 0; i < n; ++i) a[i][n] /= a[i][i];
  return true;
}

struct Scaling {
  double cx = 0, cy = 0, s = 1;
};

/// Centre and scale that bring the points near the unit square, for a well-conditioned fit.
Scaling Normalize(const PointF* p, int n) {
  Scaling t;
  for (int i = 0; i < n; ++i) {
    t.cx += p[i].x;
    t.cy += p[i].y;
  }
  t.cx /= n;
  t.cy /= n;
  double spread = 0;
  for (int i = 0; i < n; ++i) spread += Abs(p[i].x - t.cx) + Abs(p[i].y - t.cy);
  t.s = spread > 0 ? n / spread : 1;
  return t;
}

} // namespace

bool FitHomography(const PointF* from, const PointF* to, int n, Homography& out) {
  if (n < 4) return false;
  const Scaling f = Normalize(from, n);
  const Scaling t = Normalize(to, n);
  double a[8][9] = {};
  auto accumulate = [&a](const double row[9]) {
    for (int i = 0; i < 8; ++i) {
      if (row[i] == 0) continue;
      for (int j = 0; j < 9; ++j) a[i][j] += row[i] * row[j];
    }
  };
  for (int i = 0; i < n; ++i) {
    const double x = (from[i].x - f.cx) * f.s;
    const double y = (from[i].y - f.cy) * f.s;
    const double u = (to[i].x - t.cx) * t.s;
    const double v = (to[i].y - t.cy) * t.s;
    const double ru[9] = {x, y, 1, 0, 0, 0, -u * x, -u * y, u};
    const double rv[9] = {0, 0, 0, x, y, 1, -v * x, -v * y, v};
    accumulate(ru);
    accumulate(rv);
  }
  if (!Solve<8>(a)) return false;
  // Undo the scaling: out = T^-1 * h * F.
  const double h[9] = {a[0][8], a[1][8], a[2][8], a[3][8], a[4][8], a[5][8], a[6][8], a[7][8], 1};
  double g[9];
  for (int r = 0; r < 3; ++r) {
    g[3 * r] = h[3 * r] * f.s;
    g[3 * r + 1] = h[3 * r + 1] * f.s;
    g[3 * r + 2] = h[3 * r + 2] - g[3 * r] * f.cx - g[3 * r + 1] * f.cy;
  }
  for (int c = 0; c < 3; ++c) {
    out.m[c] = static_cast<float>(g[c] / t.s + t.cx * g[6 + c]);
    out.m[3 + c] = static_cast<float>(g[3 + c] / t.s + t.cy * g[6 + c]);
    out.m[6 + c] = static_cast<float>(g[6 + c]);
  }
  return true;
}

/// Whether bytes can be GB 18030 text: whole characters, and no control characters.
static bool MayBeGb18030(const uint8_t* bytes, int count) {
  auto trail = [&](int i, int lo, int hi) { return i < count && bytes[i] >= lo && bytes[i] <= hi; };
  for (int i = 0; i < count; ++i) {
    const int b = bytes[i];
    if (b < 0x80) {
      if (b < 0x20 && b != '\t' && b != '\n' && b != '\r') return false;
      continue;
    }
    if (b == 0x80 || b == 0xFF) return false;
    if (trail(i + 1, 0x30, 0x39)) {
      if (!trail(i + 2, 0x81, 0xFE) || !trail(i + 3, 0x30, 0x39)) return false;
      i += 3;
    } else {
      if (!trail(i + 1, 0x40, 0xFE) || bytes[i + 1] == 0x7F) return false;
      ++i;
    }
  }
  return true;
}

void TextBuilder::GuessEncoding(int fallback, bool mayBeUtf8) {
  const int end = spans_.empty() ? bytes_.size() : spans_[0].start;
  bool ascii = true;
  bool utf8 = true;
  for (int i = 0; i < end && utf8;) {
    const int b = bytes_[i];
    int more = 0;
    if (b >= 0x80) {
      ascii = false;
      more = b >= 0xC2 && b < 0xE0 ? 1 : b >= 0xE0 && b < 0xF0 ? 2 : b >= 0xF0 && b < 0xF5 ? 3 : -1;
    }
    if (more < 0 || i + more >= end) {
      utf8 = more == 0;
      break;
    }
    for (int k = 1; k <= more; ++k) utf8 = utf8 && (bytes_[i + k] & 0xC0) == 0x80;
    if (more == 2) utf8 = utf8 && !(b == 0xE0 && bytes_[i + 1] < 0xA0) && !(b == 0xED && bytes_[i + 1] > 0x9F);
    if (more == 3) utf8 = utf8 && !(b == 0xF0 && bytes_[i + 1] < 0x90) && !(b == 0xF4 && bytes_[i + 1] > 0x8F);
    i += more + 1;
  }
  if (ascii || end == 0) return;
  int eci = utf8 && mayBeUtf8 ? kEciUtf8 : fallback;
  if (eci == kEciGb18030 && !MayBeGb18030(bytes_.data(), end)) eci = kEciBinary;
  const EciSpan first = {eci, 0, false};
  spans_.push(first);
  for (int i = spans_.size() - 1; i > 0; --i) spans_[i] = spans_[i - 1];
  spans_[0] = first;
}

bool Scene::Covered(PointF p) const {
  const PointF q = p * level.scale;
  for (const Symbol& s : out) {
    if (Inside(s.corners, q)) return true;
  }
  return false;
}

void Scene::Add(Symbol symbol) {
  PointF center;
  for (PointF& c : symbol.corners) {
    c = c * level.scale;
    center = center + c * 0.25f;
  }
  for (const Symbol& s : out) {
    if (s.format == symbol.format && SameBytes(s, symbol) && Inside(s.corners, center)) return;
  }
  if (!Full()) out.push(symbol);
}

Symbols Read(const uint8_t* luminance, int width, int height, int rowStride, const Options& options,
             Workspace& workspace) {
  Arena& arena = workspace.arena();
  arena.Reset();
  // Room for as many as will ever be asked for: growing it later would undo rewinding.
  Vec<Symbol> out(arena, Clamp(options.maxSymbols, 1, 255));
  if (width < 16 || height < 16 || (options.formats & kAllFormats) == 0) return {out.data(), 0};

  const bool wantsLight = options.tryInvert && (options.formats & (kDotCode | kHanXin)) != 0;
  Level level = MakeLevel(arena, luminance, width, height, rowStride, 1);
  for (;;) {
    const Arena::Mark start = arena.Here();
    Vec<Blob> dark(arena, 1024);
    Vec<Blob> light(arena, 1024);
    FindBlobs(arena, level, dark, wantsLight ? &light : nullptr);
    const BlobIndex darkIndex(arena, dark, level.width, level.height);
    const BlobIndex lightIndex(arena, light, level.width, level.height);
    Scene scene{arena, level, &darkIndex, wantsLight ? &lightIndex : nullptr, options, out};
    // What a reader leaves behind is only of use if it found something.
    auto run = [&](uint32_t formats, void (*read)(Scene&)) {
      if ((options.formats & formats) == 0) return;
      const Arena::Mark before = arena.Here();
      const int found = out.size();
      read(scene);
      if (out.size() == found) arena.Rewind(before);
    };
    run(kPostal, ReadPostal);
    run(kHanXin, ReadHanXin);
    run(kDotCode, ReadDotCodes);
    if (!options.tryDownscale || out.size() > 0) break;
    if (Min(level.width, level.height) < 240) break;
    // The smaller image is made from this one, whose pixels and black points lie before `start`.
    arena.Rewind(start);
    level = Halve(arena, level);
  }
  return {out.data(), out.size()};
}

} // namespace jackalope
