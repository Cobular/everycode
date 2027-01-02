// SPDX-License-Identifier: AGPL-3.0-or-later
//
// Han Xin Code (ISO/IEC 20830). Each corner has a finder of three nested shapes: a solid 3x3
// block and two thin L's around it. Their centres of mass lie on the symbol's diagonal at
// known distances, so a finder gives its position, direction and module size at any angle.

#include "Detail.hpp"
#include "ReedSolomon.hpp"
#include "Tables.hpp"

namespace jackalope {

namespace {

constexpr BinaryField<256, 0x163> kField256;
constexpr BinaryField<16, 0x13> kField16;

// --- Bits to text ---

class BitReader {
 public:
  BitReader(const uint8_t* bits, int count) : bits_(bits), count_(count) {}
  int left() const { return count_ - at_; }
  /// The next n bits, or -1 past the end.
  int Read(int n) {
    if (left() < n) {
      at_ = count_;
      return -1;
    }
    int v = 0;
    while (n-- > 0) v = v << 1 | bits_[at_++];
    return v;
  }
  bool OnlyZerosLeft() const {
    for (int i = at_; i < count_; ++i) {
      if (bits_[i] != 0) return false;
    }
    return true;
  }

 private:
  const uint8_t* bits_;
  int count_;
  int at_ = 0;
};

/// The codes of text mode, in its two subsets.
int TextCharacter(int subset, int v) {
  if (subset == 0) return v < 10 ? '0' + v : v < 36 ? 'A' + v - 10 : 'a' + v - 36;
  if (v < 28) return v;
  if (v < 44) return 0x20 + v - 28;
  if (v < 51) return 0x3A + v - 44;
  if (v < 57) return 0x5B + v - 51;
  return 0x7B + v - 57;
}

/// GB 18030 two-byte codes of the two Chinese character regions.
bool RegionCharacter(int region, int v, TextBuilder& text) {
  int lead;
  int trail;
  if (region == 1) {
    if (v < 3760) {
      lead = 0xB0 + v / 94;
      trail = 0xA1 + v % 94;
    } else if (v < 4042) {
      lead = 0xA1 + (v - 3760) / 94;
      trail = 0xA1 + (v - 3760) % 94;
    } else if (v < 4074) {
      lead = 0xA8;
      trail = 0xA1 + v - 4042;
    } else {
      return false;
    }
  } else {
    if (v >= 3008) return false;
    lead = 0xD8 + v / 94;
    trail = 0xA1 + v % 94;
  }
  text.Byte(lead);
  text.Byte(trail);
  return true;
}

bool DecodeText(BitReader in, TextBuilder& text, Symbol& out) {
  bool gs1 = false;
  // Chinese characters are in GB 18030 whatever ECI the bytes around them are in.
  int eci = -1;
  bool inChinese = false;
  auto chinese = [&](bool on) {
    if (eci >= 0 && on != inChinese) text.Eci(on ? kEciGb18030 : eci, !on);
    inChinese = on;
  };
  bool anyChinese = false;

  while (!in.OnlyZerosLeft()) {
    const int mode = in.Read(4);
    if (mode < 0) return false;
    switch (mode) {
      case 1: {
        int last = -1;
        for (;;) {
          const int v = in.Read(10);
          if (v < 0) return false;
          if (v == 1000 && gs1) {
            if (last >= 0) text.TwoDigits(last / 10), text.Byte('0' + last % 10);
            last = -1;
            text.Byte(0x1D);
            continue;
          }
          if (v >= 1021) {
            // The end mark says how many digits the last group has.
            const int digits = v - 1020;
            if (last < 0) break;
            if ((digits == 1 && last > 9) || (digits == 2 && last > 99)) return false;
            if (digits == 3) text.Byte('0' + last / 100);
            if (digits >= 2) text.Byte('0' + last / 10 % 10);
            text.Byte('0' + last % 10);
            break;
          }
          if (v >= 1000) return false;
          if (last >= 0) text.TwoDigits(last / 10), text.Byte('0' + last % 10);
          last = v;
        }
        break;
      }
      case 2: {
        int subset = 0;
        for (;;) {
          const int v = in.Read(6);
          if (v < 0) return false;
          if (v == 63) break;
          if (v == 62) {
            subset = 1 - subset;
          } else {
            text.Byte(TextCharacter(subset, v));
          }
        }
        break;
      }
      case 3: {
        const int count = in.Read(13);
        if (count < 0 || in.left() < count * 8) return false;
        for (int i = 0; i < count; ++i) text.Byte(in.Read(8));
        break;
      }
      case 4:
      case 5: {
        int region = mode - 3;
        chinese(true);
        anyChinese = true;
        for (;;) {
          const int v = in.Read(12);
          if (v < 0) return false;
          if (v == 4095) break;
          if (v == 4094) {
            region = 3 - region;
          } else if (!RegionCharacter(region, v, text)) {
            return false;
          }
        }
        chinese(false);
        break;
      }
      case 6: {
        chinese(true);
        anyChinese = true;
        for (;;) {
          const int v = in.Read(15);
          if (v < 0) return false;
          if (v == 0x7FFF) break;
          if (v >= 126 * 190) return false;
          const int trail = v % 190;
          text.Byte(0x81 + v / 190);
          text.Byte(trail < 63 ? 0x40 + trail : 0x41 + trail);
        }
        chinese(false);
        break;
      }
      case 7: {
        const int v = in.Read(21);
        if (v < 0 || v >= 126 * 12600) return false;
        chinese(true);
        anyChinese = true;
        text.Byte(0x81 + v / 12600);
        text.Byte(0x30 + v / 1260 % 10);
        text.Byte(0x81 + v / 10 % 126);
        text.Byte(0x30 + v % 10);
        chinese(false);
        break;
      }
      case 8: {
        int value = in.Read(8);
        if (value < 0) return false;
        if ((value & 0x80) != 0) {
          const int more = (value & 0x40) != 0 ? 16 : 8;
          const int rest = in.Read(more);
          if (rest < 0 || (value & 0xE0) == 0xE0) return false;
          value = (value & (more == 8 ? 0x3F : 0x1F)) << more | rest;
        }
        if (value > 811799) return false;
        eci = value;
        text.Eci(value, true);
        break;
      }
      case 14:
        // 1110 0001 opens GS1 data. The Unicode and URI modes are not supported.
        if (in.Read(4) != 1 || gs1 || text.size() > 0) return false;
        gs1 = true;
        break;
      case 15:
        if (in.Read(4) != 15 || !gs1) return false;
        if (!in.OnlyZerosLeft()) return false;
        break;
      default:
        return false;
    }
  }
  if (text.size() == 0) return false;
  // Without an ECI everything is GB 18030, unless plain bytes turn out to be UTF-8.
  text.GuessEncoding(kEciGb18030, !anyChinese);
  out.isGS1 = gs1;
  out.identifier[0] = ']';
  out.identifier[1] = 'h';
  out.identifier[2] = gs1 ? '2' : '0';
  return true;
}

// --- Modules to codewords ---

/// What a cell is before any data is placed.
enum Cell : uint8_t { kLightCell = 0, kDarkCell = 1, kDataCell = 2 };

/// The fixed pattern of a version: finders, alignment pattern and the format areas.
uint8_t* BuildPattern(Arena& arena, int version) {
  const int n = 21 + 2 * version;
  uint8_t* cells = arena.Array<uint8_t>(n * n);
  for (int i = 0; i < n * n; ++i) cells[i] = kDataCell;
  const HanXinVersion& v = kHanXinVersions[version - 1];
  const int k = v.alignmentSpacing;
  if (v.alignmentCount > 0) {
    const int r = n - k * v.alignmentCount;
    // (i, j) as in BWIPP: j from the right edge, i from the top.
    auto set = [&](int j, int i, uint8_t value) { cells[i * n + n - 1 - j] = value; };
    auto both = [&](int j, int i, uint8_t value) {
      set(j, i, value);
      set(i, j, value);
    };
    int stagger = 0;
    for (int i = 0; i < n; stagger = 1 - stagger) {
      for (int j = 0; j < n; ++j) {
        const bool on = j + r < n ? ((j / k + stagger) % 2 == 0 && !(i == 0 && j < k)) || j % k == 0
                                  : (v.alignmentCount + stagger) % 2 == 0;
        if (!on) continue;
        both(j, i, kDarkCell);
        if (i + 1 < n && j + 1 < n) both(j + 1, i + 1, kLightCell);
      }
      i = i + r == n ? n - 1 : i + k;
    }
    for (int i = k; i <= n - 2; i += k) {
      if (i / k % 2 != 0) {
        both(0, i - 1, kLightCell);
        both(0, i + 1, kLightCell);
        both(1, i - 1, kLightCell);
        both(1, i, kLightCell);
        both(1, i + 1, kLightCell);
      }
      if (cells[(i - 1) * n + n - 1 - (n - 1)] != kDarkCell) {
        both(n - 1, i - 1, kLightCell);
        both(n - 2, i - 1, kLightCell);
        both(n - 2, i, kLightCell);
        both(n - 2, i + 1, kLightCell);
        both(n - 1, i + 1, kLightCell);
      }
    }
  }
  // Finder and separator, rows from the outside in. The bottom-left one is turned inside out.
  constexpr uint8_t kFinder[8] = {0xFE, 0x80, 0xBE, 0xA0, 0xAE, 0xAE, 0xAE, 0x00};
  constexpr uint8_t kBottomLeft[8] = {0xEA, 0xEA, 0xEA, 0x0A, 0xFA, 0x02, 0xFE, 0x00};
  for (int y = 0; y < 9; ++y) {
    for (int x = 0; x < 9; ++x) {
      const bool inside = x < 8 && y < 8;
      const uint8_t a = inside ? kFinder[y] >> (7 - x) & 1 : 0;
      const uint8_t b = inside ? kBottomLeft[y] >> (7 - x) & 1 : 0;
      cells[y * n + x] = a;
      cells[y * n + n - 1 - x] = a;
      cells[(n - 1 - y) * n + n - 1 - x] = a;
      cells[(n - 1 - y) * n + x] = b;
    }
  }
  return cells;
}

struct CellPosition {
  int x, y;
};

/// Where bit i (0-33) of the format information is, in either of its two copies.
CellPosition FormatCell(int n, int copy, int i) {
  CellPosition a;
  CellPosition b;
  if (i < 9) {
    a = {i, 8};
    b = {n - 1 - i, n - 9};
  } else if (i < 17) {
    a = {8, 16 - i};
    b = {n - 9, n - 17 + i};
  } else if (i < 26) {
    a = {n - 9, i - 17};
    b = {8, n + 16 - i};
  } else {
    a = {n - 34 + i, 8};
    b = {33 - i, n - 9};
  }
  return copy == 0 ? a : b;
}

struct FormatInfo {
  int version, ecLevel, mask;
  int fixed;
};

bool DecodeFormat(const bool bits[34], FormatInfo& out) {
  uint8_t nibbles[7];
  for (int i = 0; i < 7; ++i) {
    int v = 0;
    for (int k = 0; k < 4; ++k) v = v << 1 | (bits[4 * i + k] ? 1 : 0);
    nibbles[i] = static_cast<uint8_t>(v);
  }
  const int fixed = CorrectErrors(kField16, nibbles, 7, 4, nullptr, 0);
  if (fixed < 0) return false;
  const int value = nibbles[0] << 8 | nibbles[1] << 4 | nibbles[2];
  out.version = (value >> 4) - 20;
  out.ecLevel = (value >> 2 & 3) + 1;
  out.mask = value & 3;
  out.fixed = fixed;
  return out.version >= 1 && out.version <= 84;
}

bool IsFlipped(int mask, int x, int y) {
  const int i = x + 1;
  const int j = y + 1;
  switch (mask) {
    case 1: return (i + j) % 2 == 0;
    case 2: return ((i + j) % 3 + i % 3) % 2 == 0;
    case 3: return (i % j + j % i + i % 3 + j % 3) % 2 == 0;
    default: return false;
  }
}

/// Corrects the data and decodes it. `bits` are the data cells in reading order, unmasked.
bool DecodeData(Arena& arena, const uint8_t* bits, int numBits, int version, int ecLevel, Symbol& out) {
  const auto& groups = kHanXinVersions[version - 1].blocks[ecLevel - 1];
  int total = 0;
  for (const auto& g : groups) total += g[0] * (g[1] + g[2]);
  if (numBits < total * 8) return false;

  // Codewords are dealt out every thirteenth, so that a smudge hits many blocks.
  uint8_t* codewords = arena.Array<uint8_t>(total);
  int at = 0;
  for (int start = 0; start < 13; ++start) {
    for (int i = start; i < total; i += 13) {
      int v = 0;
      for (int k = 0; k < 8; ++k) v = v << 1 | bits[at++];
      codewords[i] = static_cast<uint8_t>(v);
    }
  }
  uint8_t* data = arena.Array<uint8_t>(total * 8);
  int dataBits = 0;
  int corrected = 0;
  uint8_t* block = codewords;
  for (const auto& g : groups) {
    for (int b = 0; b < g[0]; ++b) {
      const int fixed = CorrectErrors(kField256, block, g[1] + g[2], g[2], nullptr, 0);
      if (fixed < 0) return false;
      corrected += fixed;
      for (int i = 0; i < g[1]; ++i) {
        for (int k = 7; k >= 0; --k) data[dataBits++] = block[i] >> k & 1;
      }
      block += g[1] + g[2];
    }
  }
  TextBuilder text(arena);
  if (!DecodeText(BitReader(data, dataBits), text, out)) return false;
  text.MoveTo(out);
  out.format = kHanXin;
  out.version = version;
  out.ecLevel = ecLevel;
  out.corrected = corrected;
  return true;
}

// --- Image to modules ---

/// One corner's finder: the centres of its block and its two L's.
struct Finder {
  PointF block, inner, outer;
  /// From the block towards the corner of the L's, one unit long.
  PointF direction;
  /// Pixels per module along the diagonal.
  float module;
};

// Distances along the diagonal from the block's centre to the L's centres of mass.
constexpr float kInnerOffset = 1.8889f;
constexpr float kOuterOffset = 3.3846f;
constexpr float kRoot2 = 1.41421356f;

class Detector {
 public:
  Detector(Scene& scene, const BlobIndex& blobs, bool inverted)
      : scene_(scene), blobs_(blobs), sign_(inverted ? -1.0f : 1.0f), inverted_(inverted), finders_(scene.arena, 32) {}

  void Run() {
    for (int i = 0; i < blobs_.size(); ++i) FindFinders(blobs_[i]);
    const int n = Min(finders_.size(), kMaxFinders);
    if (n < 3) return;
    for (int a = 0; a < n; ++a) {
      for (int b = 0; b < n && !scene_.Full(); ++b) {
        if (a != b && !scene_.Covered(finders_[a].block)) TryDiagonal(finders_[a], finders_[b], n);
      }
    }
  }

 private:
  static constexpr int kMaxFinders = 48;
  /// How much larger the modules may look at one corner than at another, seen at an angle.
  static constexpr float kMaxScaleChange = 3.2f;

  void FindFinders(const Blob& block) {
    if (block.area < 9 || block.length > 1.7f * block.width || block.solidity < 0.84f) return;
    const float module = Sqrt(block.area * (1.0f / 9));
    Finder best{};
    float bestError = 1;
    // The outer L, then the inner one on the way to it.
    blobs_.ForEachNear(block.center, 7.2f * module, [&](int i) {
      const Blob& outer = blobs_[i];
      const float ratio = outer.area / block.area;
      if (ratio < 0.85f || ratio > 2.3f || outer.solidity > 0.75f) return;
      const PointF to = outer.center - block.center;
      const float distance = Length(to);
      if (distance < 3.2f * module || distance > 7.0f * module) return;
      const PointF expected = block.center + to * (kInnerOffset / kOuterOffset);
      blobs_.ForEachNear(expected, 0.9f * module, [&](int j) {
        const Blob& inner = blobs_[j];
        const float share = inner.area / block.area;
        if (share < 0.55f || share > 1.65f || inner.area > outer.area || inner.solidity > 0.85f) return;
        const float error = Length(inner.center - expected) / module;
        if (error >= bestError) return;
        bestError = error;
        best = {block.center, inner.center, outer.center, to * (1 / distance), distance / (kOuterOffset * kRoot2)};
      });
    });
    if (bestError < 0.6f) finders_.push(best);
  }

  /// Takes a and b as opposite corners: top-right and bottom-left, whose finders point the
  /// same way, or top-left and bottom-right, which point away from each other.
  void TryDiagonal(const Finder& a, const Finder& b, int n) {
    const PointF between = b.block - a.block;
    const float distance = Length(between);
    const float module = Sqrt(a.module * b.module);
    const float steps = distance / (module * kRoot2);
    if (steps < 10 || steps > 210) return;
    if (a.module > kMaxScaleChange * b.module || b.module > kMaxScaleChange * a.module) return;
    // The first finder always points straight away from the second.
    if (Dot(between, a.direction) > -0.72f * distance) return;
    const float facing = Dot(a.direction, b.direction);
    const bool isSide = facing > 0.55f;
    if (!isSide && facing > -0.55f) return;
    if (!isSide && &a > &b) return;

    // The other two corners, one on each side of the diagonal.
    const Finder* side[2] = {nullptr, nullptr};
    const PointF middle = (a.block + b.block) * 0.5f;
    for (int i = 0; i < n; ++i) {
      const Finder& f = finders_[i];
      if (&f == &a || &f == &b) continue;
      const PointF d = f.block - middle;
      const float across = Cross(between, d) / distance;
      const float along = Dot(between, d) / distance;
      if (Abs(across) < 0.2f * distance || Abs(across) > 1.1f * distance) continue;
      if (Abs(along) > 0.5f * distance) continue;
      if (Abs(Dot(f.direction, a.direction)) > 0.75f) continue;
      if (f.module > kMaxScaleChange * module || module > kMaxScaleChange * f.module) continue;
      side[across > 0 ? 1 : 0] = &f;
    }
    if (side[0] == nullptr && side[1] == nullptr) return;

    if (isSide) {
      // Seen from the top right, the top left is on the right-hand side of the way down.
      if (Try(side[1], &a, side[0], &b, false)) return;
      Try(side[0], &a, side[1], &b, true);
    } else {
      // Top-left and bottom-right look alike; the third finder tells them apart.
      const Finder* right = nullptr;
      const Finder* left = nullptr;
      int rightSide = 0;
      for (int k = 0; k < 2; ++k) {
        if (side[k] == nullptr) continue;
        const bool outward = Dot(side[k]->direction, side[k]->block - middle) > 0;
        (outward ? right : left) = side[k];
        rightSide = outward ? k : 1 - k;
      }
      const bool aIsTopLeft = rightSide == 0;
      if (Try(aIsTopLeft ? &a : &b, right, aIsTopLeft ? &b : &a, left, false)) return;
      Try(aIsTopLeft ? &b : &a, right, aIsTopLeft ? &a : &b, left, true);
    }
  }

  bool Fit(const Finder* const f[4], int n, Homography& map) const {
    PointF from[12];
    PointF to[12];
    int count = 0;
    const auto s = static_cast<float>(n);
    const PointF blocks[4] = {{5.5f, 5.5f}, {s - 5.5f, 5.5f}, {s - 5.5f, s - 5.5f}, {1.5f, s - 1.5f}};
    constexpr PointF kDirections[4] = {{-1, -1}, {1, -1}, {1, 1}, {1, -1}};
    for (int k = 0; k < 4; ++k) {
      if (f[k] == nullptr) continue;
      from[count] = blocks[k];
      to[count++] = f[k]->block;
      from[count] = blocks[k] + kDirections[k] * kInnerOffset;
      to[count++] = f[k]->inner;
      from[count] = blocks[k] + kDirections[k] * kOuterOffset;
      to[count++] = f[k]->outer;
    }
    return FitHomography(from, to, count, map);
  }

  float Sample(PointF p, PointF across, PointF down) const {
    const Level& level = scene_.level;
    return sign_ * (2 * level.Darkness(p) + level.Darkness(p + across) + level.Darkness(p - across) +
                    level.Darkness(p + down) + level.Darkness(p - down));
  }

  bool ReadFormat(const Homography& map, int n, FormatInfo& best) const {
    bool found = false;
    for (int copy = 0; copy < 2; ++copy) {
      bool bits[34];
      for (int i = 0; i < 34; ++i) {
        const CellPosition c = FormatCell(n, copy, i);
        const PointF p = {static_cast<float>(c.x) + 0.5f, static_cast<float>(c.y) + 0.5f};
        bits[i] = Sample(map(p), (map({p.x + 0.25f, p.y}) - map(p)), (map({p.x, p.y + 0.25f}) - map(p))) > 0;
      }
      FormatInfo info;
      if (DecodeFormat(bits, info) && (!found || info.fixed < best.fixed)) {
        best = info;
        found = true;
      }
    }
    return found;
  }

  bool Try(const Finder* tl, const Finder* tr, const Finder* br, const Finder* bl, bool mirrored) {
    const Finder* const f[4] = {tl, tr, br, bl};
    float steps = 0;
    int pairs = 0;
    auto measure = [&](const Finder* a, const Finder* b, float offset) {
      if (a == nullptr || b == nullptr) return;
      steps += Length(b->block - a->block) / (Sqrt(a->module * b->module) * kRoot2) + offset;
      ++pairs;
    };
    measure(tl, br, 11);
    measure(tr, bl, 7);
    const int estimate = RoundInt((steps / static_cast<float>(pairs) - 21) * 0.5f);
    const int slack = 1 + estimate / 14;
    for (int d = 0; d <= 2 * slack; ++d) {
      const int version = estimate + ((d & 1) != 0 ? (d + 1) / 2 : -d / 2);
      if (version < 1 || version > 84) continue;
      Homography map;
      FormatInfo info;
      if (!Fit(f, 21 + 2 * version, map) || !ReadFormat(map, 21 + 2 * version, info)) continue;
      // The version read must agree with the size measured.
      if (Abs(info.version - estimate) > slack) continue;
      if (info.version != version && !Fit(f, 21 + 2 * info.version, map)) continue;
      if (Decode(map, info, mirrored)) return true;
    }
    return false;
  }

  bool Decode(const Homography& map, const FormatInfo& info, bool mirrored) {
    Arena& arena = scene_.arena;
    const int n = 21 + 2 * info.version;
    const uint8_t* pattern = BuildPattern(arena, info.version);
    uint8_t* bits = arena.Array<uint8_t>(n * n);
    for (int attempt = 0; attempt < 2; ++attempt) {
      const PointF* mesh = attempt == 0 ? nullptr : FitMesh(map, pattern, n);
      if (attempt == 1 && mesh == nullptr) return false;
      int count = 0;
      for (int y = 0; y < n; ++y) {
        for (int x = 0; x < n; ++x) {
          if (pattern[y * n + x] != kDataCell) continue;
          const PointF c = {static_cast<float>(x) + 0.5f, static_cast<float>(y) + 0.5f};
          PointF p = map(c);
          const PointF across = (map({c.x + 1, c.y}) - p) * 0.22f;
          const PointF down = (map({c.x, c.y + 1}) - p) * 0.22f;
          if (mesh != nullptr) p = p + MeshShift(mesh, n, c);
          const bool dark = Sample(p, across, down) > 0;
          bits[count++] = static_cast<uint8_t>(dark != IsFlipped(info.mask, x, y) ? 1 : 0);
        }
      }
      Symbol symbol;
      if (!DecodeData(arena, bits, count, info.version, info.ecLevel, symbol)) continue;
      const auto s = static_cast<float>(n);
      symbol.corners[0] = map({0, 0});
      symbol.corners[1] = map({s, 0});
      symbol.corners[2] = map({s, s});
      symbol.corners[3] = map({0, s});
      symbol.rows = symbol.columns = n;
      symbol.mask = info.mask;
      symbol.isMirrored = mirrored;
      symbol.isInverted = inverted_;
      scene_.Add(symbol);
      return true;
    }
    return false;
  }

  // For bent paper and lens distortion: how far the real modules are from the flat fit, on a
  // coarse mesh, found by matching the fixed pattern around each mesh point.
  static constexpr float kMeshStep = 8;
  static int MeshSize(int n) { return static_cast<int>(static_cast<float>(n) / kMeshStep) + 2; }

  static PointF MeshShift(const PointF* mesh, int n, PointF c) {
    const int size = MeshSize(n);
    const float fx = c.x / kMeshStep;
    const float fy = c.y / kMeshStep;
    const int x = Min(static_cast<int>(fx), size - 2);
    const int y = Min(static_cast<int>(fy), size - 2);
    const float ax = fx - static_cast<float>(x);
    const float ay = fy - static_cast<float>(y);
    const PointF* p = mesh + y * size + x;
    return (p[0] * (1 - ax) + p[1] * ax) * (1 - ay) + (p[size] * (1 - ax) + p[size + 1] * ax) * ay;
  }

  const PointF* FitMesh(const Homography& map, const uint8_t* pattern, int n) {
    if (n < 29) return nullptr;
    const int size = MeshSize(n);
    PointF* mesh = scene_.arena.Array<PointF>(size * size);
    uint8_t* known = scene_.arena.Array<uint8_t>(size * size);
    for (int i = 0; i < size * size; ++i) {
      mesh[i] = {};
      known[i] = 0;
    }
    // Outward-in from the corners, where the flat fit is right, so that each point starts
    // from what its neighbours found.
    for (int ring = 0; ring < 2 * size; ++ring) {
      for (int gy = 0; gy < size; ++gy) {
        for (int gx = 0; gx < size; ++gx) {
          if (Min(gx, size - 1 - gx) + Min(gy, size - 1 - gy) != ring) continue;
          PointF start;
          int neighbours = 0;
          for (int dy = -1; dy <= 1; ++dy) {
            for (int dx = -1; dx <= 1; ++dx) {
              const int x = gx + dx;
              const int y = gy + dy;
              if (x < 0 || y < 0 || x >= size || y >= size || known[y * size + x] == 0) continue;
              start = start + mesh[y * size + x];
              ++neighbours;
            }
          }
          if (neighbours > 0) start = start * (1 / static_cast<float>(neighbours));
          mesh[gy * size + gx] = MatchPattern(map, pattern, n, gx, gy, start);
          known[gy * size + gx] = 1;
        }
      }
    }
    // Smooth once: a single bad match should not bend its surroundings.
    PointF* smooth = scene_.arena.Array<PointF>(size * size);
    for (int y = 0; y < size; ++y) {
      for (int x = 0; x < size; ++x) {
        PointF sum = mesh[y * size + x] * 4;
        float weight = 4;
        constexpr int kAround[4][2] = {{1, 0}, {-1, 0}, {0, 1}, {0, -1}};
        for (const auto& d : kAround) {
          const int ox = x + d[0];
          const int oy = y + d[1];
          if (ox < 0 || oy < 0 || ox >= size || oy >= size) continue;
          sum = sum + mesh[oy * size + ox];
          weight += 1;
        }
        smooth[y * size + x] = sum * (1 / weight);
      }
    }
    return smooth;
  }

  PointF MatchPattern(const Homography& map, const uint8_t* pattern, int n, int gx, int gy, PointF start) const {
    const int cx = static_cast<int>(static_cast<float>(gx) * kMeshStep);
    const int cy = static_cast<int>(static_cast<float>(gy) * kMeshStep);
    PointF points[121];
    float signs[121];
    int count = 0;
    int dark = 0;
    for (int y = Max(0, cy - 5); y <= Min(n - 1, cy + 5); ++y) {
      for (int x = Max(0, cx - 5); x <= Min(n - 1, cx + 5); ++x) {
        const uint8_t cell = pattern[y * n + x];
        if (cell == kDataCell) continue;
        points[count] = map({static_cast<float>(x) + 0.5f, static_cast<float>(y) + 0.5f}) + start;
        signs[count++] = cell == kDarkCell ? sign_ : -sign_;
        dark += cell == kDarkCell ? 1 : 0;
      }
    }
    if (dark < 5 || count - dark < 5) return start;
    const PointF c = {static_cast<float>(cx), static_cast<float>(cy)};
    const PointF ux = map({c.x + 1, c.y}) - map(c);
    const PointF uy = map({c.x, c.y + 1}) - map(c);
    PointF best = start;
    float bestScore = 0;
    for (int sy = -5; sy <= 5; ++sy) {
      for (int sx = -5; sx <= 5; ++sx) {
        const PointF shift = ux * (static_cast<float>(sx) * 0.16f) + uy * (static_cast<float>(sy) * 0.16f);
        float score = 0;
        for (int i = 0; i < count; ++i) score += signs[i] * scene_.level.Darkness(points[i] + shift);
        // Prefer staying put when two places match equally well.
        score *= 1 - 0.004f * static_cast<float>(sx * sx + sy * sy);
        if (score > bestScore) {
          bestScore = score;
          best = start + shift;
        }
      }
    }
    return best;
  }

  Scene& scene_;
  const BlobIndex& blobs_;
  float sign_;
  bool inverted_;
  Vec<Finder> finders_;
};

} // namespace

void ReadHanXin(Scene& scene) {
  Detector(scene, *scene.dark, false).Run();
  if (scene.light != nullptr) Detector(scene, *scene.light, true).Run();
}

bool DecodeHanXinBits(const uint8_t* bits, int numBits, Workspace& workspace, Symbol& out) {
  workspace.arena().Reset();
  TextBuilder text(workspace.arena());
  if (!DecodeText(BitReader(bits, numBits), text, out)) return false;
  text.MoveTo(out);
  out.format = kHanXin;
  return true;
}

} // namespace jackalope
