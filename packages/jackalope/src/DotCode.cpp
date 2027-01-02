// SPDX-License-Identifier: AGPL-3.0-or-later
//
// DotCode (AIM). A DotCode has no finder pattern: it is a checkerboard grid of round dots, a
// little over half of them printed. So the detector looks for the grid itself. From a dot and
// two neighbours at right angles it guesses the grid's two diagonal directions, then walks
// outward from dot to dot, letting the directions drift to follow perspective and curved
// packaging, and finally samples the image where no dot was found.

#include "Detail.hpp"
#include "ReedSolomon.hpp"
#include "Tables.hpp"

namespace jackalope {

namespace {

constexpr PrimeField<113, 3> kField113;

constexpr int kMinDots = 14;
constexpr int kMaxSide = 200;
constexpr int kMaxCodewords = 1200;

struct PatternValues {
  int8_t value[512];
  constexpr PatternValues() : value{} {
    for (int8_t& v : value) v = -1;
    for (int i = 0; i < 113; ++i) value[kDotCodePatterns[i]] = static_cast<int8_t>(i);
  }
};
constexpr PatternValues kPatternValues;

// --- Codewords to text ---

/// The code sets, and the codewords that mean the same in A, B and C.
enum class Set { A, B, C };

class Decoder {
 public:
  Decoder(Arena& arena, const uint8_t* codewords, int count) : text_(arena), in_(codewords), count_(count) {}

  bool Run(Symbol& out) {
    ReadAppendInfo();
    // A symbol that starts with two digits and no FNC1 is GS1; FNC1 first says it is not.
    isGs1_ = false;
    bool first = true;
    while (at_ < count_) {
      if (binary_) {
        if (!ReadBinary()) return false;
      } else if (!ReadOne(first)) {
        return false;
      }
      first = false;
    }
    EndMacro();
    if (text_.size() == 0 && !readerInit_) return false;
    text_.GuessEncoding(kEciLatin1);
    text_.MoveTo(out);
    out.isGS1 = isGs1_;
    out.isReaderInit = readerInit_;
    out.identifier[0] = ']';
    out.identifier[1] = 'J';
    out.identifier[2] = isGs1_ ? '1' : '0';
    out.sequenceIndex = sequenceIndex_;
    out.sequenceSize = sequenceSize_;
    return true;
  }

 private:
  static constexpr int kFnc1 = 107, kFnc2 = 108, kFnc3 = 109, kUpperA = 110, kUpperB = 111;

  /// FNC2 as the last message codeword marks one part of a longer message. The two
  /// characters before it, 1-9 then A-Z, are this part's position and the number of parts.
  void ReadAppendInfo() {
    int last = count_;
    while (last > 0 && in_[last - 1] == kPad) --last;
    if (last < 3 || in_[last - 1] != kFnc2) return;
    auto part = [](int v) { return v >= 17 && v <= 25 ? v - 16 : v >= 33 && v <= 58 ? v - 23 : 0; };
    const int index = part(in_[last - 3]);
    const int size = part(in_[last - 2]);
    if (index < 1 || size < 2 || index > size) return;
    sequenceIndex_ = index - 1;
    sequenceSize_ = size;
    count_ = last - 3;
  }

  void EndMacro() {
    if (macro_ == 0) return;
    if (macro_ != 100) text_.Byte(0x1E);
    text_.Byte(0x04);
    macro_ = 0;
  }

  bool ReadEci() {
    if (at_ >= count_) return false;
    int value = in_[at_++];
    if (value >= 40) {
      if (at_ + 1 >= count_) return false;
      value = (value - 40) * 12769 + in_[at_] * 113 + in_[at_ + 1] + 40;
      at_ += 2;
    }
    if (value > 811799) return false;
    text_.Eci(value, true);
    return true;
  }

  void Digits(int v) { text_.TwoDigits(v); }
  void CharA(int v, int add) { text_.Byte((v < 64 ? v + 32 : v - 64) + add); }

  /// One codeword in code set B. Returns false for one that is not a character there.
  bool CharB(int v) {
    if (v < 96) {
      text_.Byte(v + 32);
    } else if (v == 96) {
      text_.Byte('\r');
      text_.Byte('\n');
    } else if (v <= 100) {
      constexpr uint8_t kControls[4] = {0x09, 0x1C, 0x1D, 0x1E};
      text_.Byte(kControls[v - 97]);
    } else {
      return false;
    }
    return true;
  }

  bool ReadOne(bool first) {
    const int v = in_[at_++];
    const Set set = shift_ > 0 ? shifted_ : set_;
    if (shift_ > 0) --shift_;

    if (v >= kFnc1) {
      switch (v) {
        case kFnc1:
          if (!first) text_.Byte(0x1D);
          return true;
        case kFnc2:
          return ReadEci();
        case kFnc3:
          if (first) {
            readerInit_ = true;
          } else {
            NewSegment();
          }
          return true;
        case kUpperA:
        case kUpperB: {
          if (at_ >= count_) return false;
          const int next = in_[at_++];
          if (next >= 96) return false;
          if (v == kUpperA) {
            CharA(next, 128);
          } else {
            text_.Byte(next + 32 + 128);
          }
          return true;
        }
        default:
          binary_ = true;
          return true;
      }
    }

    switch (set) {
      case Set::C:
        if (v < 100) {
          if (first) isGs1_ = true;
          Digits(v);
          return true;
        }
        if (v == 100) {
          // "17", a YYMMDD date, "10": the most common start of a GS1 date and batch.
          if (at_ + 2 >= count_) return false;
          if (first) isGs1_ = true;
          Digits(17);
          for (int i = 0; i < 3; ++i) {
            if (in_[at_] >= 100) return false;
            Digits(in_[at_++]);
          }
          Digits(10);
          return true;
        }
        if (v == 101) return Latch(Set::A);
        if (v == 106) {
          Latch(Set::B);
          if (first) StartMacro();
          return true;
        }
        return Shift(Set::B, v - 101);
      case Set::A:
        if (v < 96) {
          CharA(v, 0);
          return true;
        }
        if (v <= 101) return Shift(Set::B, v - 95);
        if (v == 102) return Latch(Set::B);
        if (v == 106) return Latch(Set::C);
        return Shift(Set::C, v - 101);
      case Set::B:
        if (CharB(v)) return true;
        if (v == 101) return Shift(Set::A, 1);
        if (v == 102) return Latch(Set::A);
        if (v == 106) return Latch(Set::C);
        return Shift(Set::C, v - 101);
    }
    return false;
  }

  bool Latch(Set set) {
    set_ = set;
    shift_ = 0;
    return true;
  }
  bool Shift(Set set, int count) {
    shifted_ = set;
    shift_ = count;
    return true;
  }

  /// Right after the first latch to B, four codewords stand for the ISO 15434 envelopes.
  void StartMacro() {
    if (at_ >= count_) return;
    const int v = in_[at_];
    if (v < 97 || v > 100) return;
    ++at_;
    macro_ = v;
    text_.Text("[)>\x1E");
    if (v == 97) text_.Text("05\x1D");
    if (v == 98) text_.Text("06\x1D");
    if (v == 99) text_.Text("12\x1D");
  }

  void NewSegment() {
    EndMacro();
    Latch(Set::C);
    binary_ = false;
  }

  bool ReadBinary() {
    const int start = at_;
    while (at_ < count_ && in_[at_] <= 102) ++at_;
    // Six base-103 digits hold five base-259 values; a shorter group holds one fewer.
    for (int i = start; i < at_; i += 6) {
      const int digits = Min(6, at_ - i);
      if (digits < 2) return false;
      uint64_t value = 0;
      for (int k = 0; k < digits; ++k) value = value * 103 + in_[i + k];
      int out[5];
      for (int k = digits - 2; k >= 0; --k) {
        out[k] = static_cast<int>(value % 259);
        value /= 259;
      }
      if (value != 0) return false;
      for (int k = 0; k < digits - 1; ++k) {
        if (!BinaryValue(out[k])) return false;
      }
    }
    if (eciBytes_ > 0) return false;
    if (at_ >= count_) return true;
    const int v = in_[at_++];
    if (v <= 108) {
      // Shift C for 2-7 codewords, then back to binary.
      for (int i = 0; i < v - 101; ++i) {
        if (at_ >= count_ || in_[at_] >= 100) return false;
        Digits(in_[at_++]);
      }
      return true;
    }
    binary_ = false;
    if (v == 109) return Latch(Set::A);
    if (v == 110) return Latch(Set::B);
    if (v == 111) return Latch(Set::C);
    NewSegment();
    return true;
  }

  bool BinaryValue(int v) {
    if (eciBytes_ > 0) {
      if (v > 255) return false;
      eci_ = eci_ * 256 + v;
      if (--eciBytes_ == 0) text_.Eci(eci_, true);
    } else if (v > 255) {
      eciBytes_ = v - 255;
      eci_ = 0;
    } else {
      text_.Byte(v);
    }
    return true;
  }

  static constexpr int kPad = 106;

  TextBuilder text_;
  const uint8_t* in_;
  int count_;
  int at_ = 0;
  Set set_ = Set::C;
  Set shifted_ = Set::C;
  int shift_ = 0;
  int macro_ = 0;
  bool binary_ = false;
  bool isGs1_ = false;
  bool readerInit_ = false;
  int eciBytes_ = 0;
  int eci_ = 0;
  int sequenceIndex_ = 0;
  int sequenceSize_ = 0;
};

// --- Grid to codewords ---

/// Darkness of every cell of an upright symbol: odd width, even height, and a dot position in
/// both top corners.
struct Grid {
  const float* cells;
  int width;
  int height;
  float At(int x, int y) const { return cells[y * width + x]; }
};

/// Reads codewords from the grid, corrects them and decodes the text.
bool DecodeGrid(Arena& arena, const Grid& grid, bool mirrored, Symbol& out) {
  const int w = grid.width;
  const int h = grid.height;
  const int numDots = w * h / 2;
  int nd = (numDots - 2) / 9 * 2 / 3;
  auto fits = [&](int data) { return (data + data / 2 + 3) * 9 + 2 <= numDots; };
  while (nd > 0 && !fits(nd)) --nd;
  while (fits(nd + 1)) ++nd;
  const int nw = nd + nd / 2 + 3;
  if (nd < 1 || nw >= kMaxCodewords) return false;

  // Columns from the left, each from the top; the six corner dots come last.
  Vec<float> dots(arena, numDots + 8);
  auto at = [&](int x, int y) { return grid.At(mirrored ? w - 1 - x : x, y); };
  const int corners[6][2] = {{w - 1, h - 2}, {0, h - 2}, {w - 2, h - 1}, {1, h - 1}, {w - 1, 0}, {0, 0}};
  for (int x = 0; x < w; ++x) {
    for (int y = x & 1; y < h; y += 2) {
      bool corner = false;
      for (const auto& c : corners) corner = corner || (c[0] == x && c[1] == y);
      if (!corner) dots.push(at(x, y));
    }
  }
  for (const auto& c : corners) dots.push(at(c[0], c[1]));

  uint8_t* codewords = arena.Array<uint8_t>(nw + 1);
  // How far each codeword is from being ambiguous; 0 for a pattern that means nothing.
  float* certainty = arena.Array<float>(nw + 1);
  codewords[0] = static_cast<uint8_t>((dots[0] > 0 ? 2 : 0) + (dots[1] > 0 ? 1 : 0));
  certainty[0] = Min(Abs(dots[0]), Abs(dots[1]));
  int clean = 0;
  for (int i = 1; i <= nw; ++i) {
    const float* d = dots.data() + 2 + (i - 1) * 9;
    // Exactly five dots are printed, so the five darkest are the ones.
    int order[9];
    int lit = 0;
    for (int k = 0; k < 9; ++k) {
      lit += d[k] > 0 ? 1 : 0;
      int j = k;
      for (; j > 0 && d[order[j - 1]] < d[k]; --j) order[j] = order[j - 1];
      order[j] = k;
    }
    clean += lit == 5 ? 1 : 0;
    int pattern = 0;
    for (int k = 0; k < 5; ++k) pattern |= 256 >> order[k];
    const int value = kPatternValues.value[pattern];
    codewords[i] = static_cast<uint8_t>(value < 0 ? 0 : value);
    certainty[i] = value < 0 ? 0 : d[order[4]] - d[order[5]];
  }
  // Chance gives about a quarter.
  if (clean * 2 < nw) return false;
  // Dots left over after the last codeword are all printed.
  int unlit = 0;
  for (int i = 2 + nw * 9; i < numDots; ++i) unlit += dots[i] > 0 ? 0 : 1;
  if (unlit * 3 > numDots - 2 - nw * 9) return false;

  const int step = nw / 112 + 1;
  int corrected = 0;
  for (int start = 0; start < step; ++start) {
    const int dataCount = (nd + 1 - start + step - 1) / step;
    const int count = (nw + 1 - start + step - 1) / step;
    const int checks = count - dataCount;
    uint8_t block[113];
    for (int i = 0; i < count; ++i) block[i] = codewords[i * step + start];
    int fixed = -1;
    // First trust everything that is a pattern, then give up the least certain codewords.
    for (int attempt = 0; attempt < 3 && fixed < 0; ++attempt) {
      uint8_t erasures[113];
      int numErasures = 0;
      for (int i = 0; i < count; ++i) {
        if (certainty[i * step + start] == 0) erasures[numErasures++] = static_cast<uint8_t>(i);
      }
      const int wanted = attempt == 0 ? 0 : (checks - 3) * attempt / 2;
      while (numErasures < wanted) {
        int worst = -1;
        for (int i = 0; i < count; ++i) {
          const float c = certainty[i * step + start];
          bool known = false;
          for (int k = 0; k < numErasures; ++k) known = known || erasures[k] == i;
          if (!known && (worst < 0 || c < certainty[worst * step + start])) worst = i;
        }
        erasures[numErasures++] = static_cast<uint8_t>(worst);
      }
      // Keep three checks in hand, so that noise does not pass for a symbol.
      if (numErasures > checks - 3) break;
      uint8_t trial[113];
      for (int i = 0; i < count; ++i) trial[i] = block[i];
      const int n = CorrectErrors(kField113, trial, count, checks, erasures, numErasures);
      if (n < 0) continue;
      int changed = 0;
      for (int i = 0; i < count; ++i) changed += trial[i] != block[i] ? 1 : 0;
      int errors = 0;
      for (int i = 0; i < count; ++i) {
        bool known = false;
        for (int k = 0; k < numErasures; ++k) known = known || erasures[k] == i;
        errors += !known && trial[i] != block[i] ? 1 : 0;
      }
      if (numErasures + 2 * errors > checks - 3) continue;
      for (int i = 0; i < count; ++i) block[i] = trial[i];
      fixed = changed;
    }
    if (fixed < 0) return false;
    corrected += fixed;
    for (int i = 0; i < count; ++i) codewords[i * step + start] = block[i];
  }
  const int mask = codewords[0];
  if (mask > 3) return false;
  constexpr int kSteps[4] = {0, 3, 7, 17};
  for (int i = 0; i < nd; ++i) {
    codewords[i + 1] = static_cast<uint8_t>((codewords[i + 1] + 113 * 113 - i * kSteps[mask] % 113) % 113);
  }
  if (!Decoder(arena, codewords + 1, nd).Run(out)) return false;
  out.format = kDotCode;
  out.mask = mask;
  out.corrected = corrected;
  return true;
}

// --- Image to grid ---

bool IsDot(const Blob& b) { return b.length <= 1.75f * b.width && b.solidity > 0.8f; }
bool SimilarSize(const Blob& a, const Blob& b) { return a.area < 2.6f * b.area && b.area < 2.6f * a.area; }

/// A dot on the grid, in steps along the two diagonals.
struct Node {
  int blob;
  int i, j;
  PointF u, v;
};

class Detector {
 public:
  /// `spots`: the blobs are spots, whose size says nothing.
  Detector(Scene& scene, const BlobIndex& blobs, bool inverted, bool spots)
      : scene_(scene), blobs_(blobs), spots_(spots), sign_(inverted ? -1.0f : 1.0f), inverted_(inverted),
        nodes_(scene.arena, 512), used_(scene.arena.Array<uint8_t>(blobs.size())) {
    for (int i = 0; i < blobs.size(); ++i) used_[i] = IsDot(blobs[i]) ? 0 : 1;
    patchColumns_ = scene.level.width / kPatch + 1;
    const int patches = patchColumns_ * (scene.level.height / kPatch + 1);
    patches_ = scene.arena.Array<uint8_t>(patches);
    for (int i = 0; i < patches; ++i) patches_[i] = 0;
  }

  void Run() {
    // A screen or a printed halftone is made of full grids; stop after a few.
    for (int i = 0; i < blobs_.size() && !scene_.Full() && numFullGrids_ < 8; ++i) {
      if (used_[i] != 0) continue;
      // Busy texture is full of spots: give up on a patch after a few that lead nowhere.
      uint8_t& failures = patches_[PatchOf(blobs_[i].center)];
      if (failures >= (spots_ ? 2 : 3)) continue;
      Node seed;
      if (!FindSeed(i, seed)) {
        ++failures;
        continue;
      }
      if (scene_.Covered(blobs_[i].center)) continue;
      Grow(seed);
      if (nodes_.size() >= kMinDots) TryDecode();
    }
  }

 private:
  /// Guesses the two diagonal directions at a dot from its neighbours, and accepts them only
  /// if the neighbours sit on the grid they span.
  bool FindSeed(int index, Node& seed) const {
    const Blob& dot = blobs_[index];
    const float size = Sqrt(dot.area * 1.2732f);
    // Diagonal neighbours are 1.4 dot pitches apart, and a dot is 0.5 to 1.1 pitches wide.
    const float reach = spots_ ? 12 : size * 4.6f;
    constexpr int kMax = 24;
    PointF near[kMax];
    float distance[kMax];
    int count = 0;
    bool crowded = false;
    blobs_.ForEachNear(dot.center, reach, [&](int i) {
      if (i == index || used_[i] == 1 || !SimilarSize(dot, blobs_[i])) return;
      const PointF d = blobs_[i].center - dot.center;
      const float length = Length(d);
      if (length > reach || length < (spots_ ? 2.6f : size * 0.9f)) return;
      int at = count;
      if (count == kMax) {
        crowded = true;
        if (length >= distance[kMax - 1]) return;
        at = kMax - 1;
      } else {
        ++count;
      }
      for (; at > 0 && distance[at - 1] > length; --at) {
        near[at] = near[at - 1];
        distance[at] = distance[at - 1];
      }
      near[at] = d;
      distance[at] = length;
    });
    (void)crowded;
    if (count < 4) return false;

    for (int a = 0; a < Min(count, 4); ++a) {
      for (int b = a + 1; b < Min(count, 7); ++b) {
        if (distance[b] > distance[a] * 1.5f) break;
        if (Abs(Dot(near[a], near[b])) > 0.35f * distance[a] * distance[b]) continue;
        // The other dots within two steps must be whole steps away.
        const float limit = distance[b] * 2.5f;
        int on = 0;
        int off = 0;
        bool diagonalStep = false;
        const float inverse = 1 / Cross(near[a], near[b]);
        for (int k = 0; k < count && distance[k] < limit; ++k) {
          const float s = Cross(near[k], near[b]) * inverse;
          const float t = Cross(near[a], near[k]) * inverse;
          const int rs = RoundInt(s);
          const int rt = RoundInt(t);
          if (Abs(s - static_cast<float>(rs)) < 0.22f && Abs(t - static_cast<float>(rt)) < 0.22f) {
            ++on;
            diagonalStep = diagonalStep || (rs != 0 && rt != 0);
          } else {
            ++off;
          }
        }
        if (on < 4 || off * 5 > on || !diagonalStep) continue;
        seed = {index, 0, 0, near[a], near[b]};
        if (Cross(seed.u, seed.v) < 0) Swap(seed.u, seed.v);
        return true;
      }
    }
    return false;
  }

  void Grow(const Node& seed) {
    nodes_.clear();
    nodes_.push(seed);
    used_[seed.blob] = 2;
    int neighbours = 0;
    for (int n = 0; n < nodes_.size(); ++n) {
      // About half of a DotCode's positions are empty. Here nearly all are taken.
      if (n >= 60 && neighbours > n * 17) {
        nodes_.clear();
        ++numFullGrids_;
        return;
      }
      const Node node = nodes_[n];
      const Blob& dot = blobs_[node.blob];
      const float inverse = 1 / Cross(node.u, node.v);
      const float reach = 2.4f * Max(Length(node.u), Length(node.v));
      // Re-fit the two directions to the neighbours while collecting them.
      float ss = 0.5f, st = 0, tt = 0.5f;
      PointF su = node.u * 0.5f;
      PointF sv = node.v * 0.5f;
      struct Found {
        int blob, i, j;
      } found[32];
      int count = 0;
      int on = 0;
      int off = 0;
      blobs_.ForEachNear(dot.center, reach, [&](int i) {
        if (i == node.blob || used_[i] == 1 || !SimilarSize(dot, blobs_[i])) return;
        const PointF d = blobs_[i].center - dot.center;
        const float s = Cross(d, node.v) * inverse;
        const float t = Cross(node.u, d) * inverse;
        const int rs = RoundInt(s);
        const int rt = RoundInt(t);
        if ((rs == 0 && rt == 0) || Abs(rs) > 2 || Abs(rt) > 2) return;
        if (Abs(s - static_cast<float>(rs)) > 0.26f || Abs(t - static_cast<float>(rt)) > 0.26f) {
          ++off;
          return;
        }
        ++on;
        const auto fs = static_cast<float>(rs);
        const auto ft = static_cast<float>(rt);
        ss += fs * fs;
        st += fs * ft;
        tt += ft * ft;
        su = su + d * fs;
        sv = sv + d * ft;
        if (used_[i] == 0 && count < 32) found[count++] = {i, rs, rt};
      });
      // Surrounded by dots that do not fit, this is the edge of the grid or never was one.
      if (on < 2 * off) continue;
      neighbours += on;
      const float det = ss * tt - st * st;
      if (det < 0.1f) continue;
      const PointF u = (su * tt - sv * st) * (1 / det);
      const PointF v = (sv * ss - su * st) * (1 / det);
      // A grid step that changes this much from one dot to the next is not a grid.
      if (Length(u - node.u) > 0.25f * Length(node.u) || Length(v - node.v) > 0.25f * Length(node.v)) continue;
      for (int k = 0; k < count; ++k) {
        used_[found[k].blob] = 2;
        nodes_.push({found[k].blob, node.i + found[k].i, node.j + found[k].j, u, v});
      }
    }
  }

  void TryDecode() {
    // Columns and rows are the sums and differences of the diagonal steps.
    int x0 = 1 << 20, y0 = 1 << 20, x1 = -(1 << 20), y1 = -(1 << 20);
    for (const Node& n : nodes_) {
      x0 = Min(x0, n.i - n.j);
      x1 = Max(x1, n.i - n.j);
      y0 = Min(y0, n.i + n.j);
      y1 = Max(y1, n.i + n.j);
    }
    const int width = x1 - x0 + 1;
    const int height = y1 - y0 + 1;
    if (width < 5 || height < 5 || width > kMaxSide || height > kMaxSide) return;
    if (nodes_.size() * 5 < width * height / 2) return;

    // The grid with a margin of two, so that an edge without dots can still be tried.
    constexpr int kMargin = 2;
    const int w = width + 2 * kMargin;
    const int h = height + 2 * kMargin;
    x0 -= kMargin;
    y0 -= kMargin;
    PointF* from = scene_.arena.Array<PointF>(nodes_.size());
    PointF* to = scene_.arena.Array<PointF>(nodes_.size());
    for (int k = 0; k < nodes_.size(); ++k) {
      const Node& n = nodes_[k];
      from[k] = {static_cast<float>(n.i - n.j - x0), static_cast<float>(n.i + n.j - y0)};
      to[k] = blobs_[n.blob].center;
    }
    Homography map;
    if (!FitHomography(from, to, nodes_.size(), map)) return;

    // Where each dot really is relative to the flat fit, spread to the cells around it.
    PointF* shift = scene_.arena.Array<PointF>(w * h);
    float* weight = scene_.arena.Array<float>(w * h);
    uint8_t* dot = scene_.arena.Array<uint8_t>(w * h);
    for (int k = 0; k < w * h; ++k) {
      shift[k] = {};
      weight[k] = 0;
      dot[k] = 0;
    }
    for (int k = 0; k < nodes_.size(); ++k) {
      const int cx = static_cast<int>(from[k].x);
      const int cy = static_cast<int>(from[k].y);
      dot[cy * w + cx] = 1;
      const PointF residual = to[k] - map(from[k]);
      for (int y = Max(0, cy - 2); y <= Min(h - 1, cy + 2); ++y) {
        for (int x = Max(0, cx - 2); x <= Min(w - 1, cx + 2); ++x) {
          const int d = (x - cx) * (x - cx) + (y - cy) * (y - cy);
          const float f = 1 / (0.25f + static_cast<float>(d));
          shift[y * w + x] = shift[y * w + x] + residual * f;
          weight[y * w + x] += f;
        }
      }
    }
    float* cells = scene_.arena.Array<float>(w * h);
    float litSum = 0;
    const PointF middle = {static_cast<float>(w) * 0.5f, static_cast<float>(h) * 0.5f};
    const PointF across = (map({middle.x + 0.5f, middle.y}) - map({middle.x - 0.5f, middle.y})) * 0.22f;
    const PointF down = (map({middle.x, middle.y + 0.5f}) - map({middle.x, middle.y - 0.5f})) * 0.22f;
    for (int y = 0; y < h; ++y) {
      for (int x = 0; x < w; ++x) {
        const int k = y * w + x;
        PointF p = map({static_cast<float>(x), static_cast<float>(y)});
        if (weight[k] > 0) p = p + shift[k] * (1 / weight[k]);
        float sum = 2 * scene_.level.Darkness(p);
        sum += scene_.level.Darkness(p + across) + scene_.level.Darkness(p - across);
        sum += scene_.level.Darkness(p + down) + scene_.level.Darkness(p - down);
        cells[k] = sum * sign_ * (1.0f / 6);
        if (dot[k] != 0) litSum += cells[k];
      }
    }
    // Cells that were not found as dots must be clearly darker than the gaps to count.
    const float lit = litSum / static_cast<float>(nodes_.size());
    for (int k = 0; k < w * h; ++k) {
      if (dot[k] != 0) {
        cells[k] = Max(cells[k], 0.5f * lit);
      } else {
        cells[k] -= 0.15f * lit;
      }
    }

    // The edges as found, then one line more or less on each side.
    constexpr int8_t kTrims[][4] = {{0, 0, 0, 0},  {-1, 0, 0, 0}, {0, -1, 0, 0}, {0, 0, -1, 0}, {0, 0, 0, -1},
                                    {1, 0, 0, 0},  {0, 1, 0, 0},  {0, 0, 1, 0},  {0, 0, 0, 1},  {2, 0, 0, 0},
                                    {0, 2, 0, 0},  {0, 0, 2, 0},  {0, 0, 0, 2}};
    for (const auto& t : kTrims) {
      const int left = kMargin + t[0];
      const int top = kMargin + t[1];
      const int right = w - 1 - kMargin - t[2];
      const int bottom = h - 1 - kMargin - t[3];
      if (((right - left + 1 + bottom - top + 1) & 1) == 0) continue;
      if (right - left < 4 || bottom - top < 4) continue;
      if (DecodeWindow(cells, w, h, left, top, right, bottom, x0, y0, map)) return;
    }
  }

  /// Turns the window so that both top corners are dot positions, and decodes it.
  bool DecodeWindow(const float* cells, int w, int h, int left, int top, int right, int bottom, int x0, int y0,
                    const Homography& map) {
    (void)h;
    const int width = right - left + 1;
    const int height = bottom - top + 1;
    auto isDotCell = [&](int x, int y) { return ((x + x0 + y + y0) & 1) == 0; };
    const bool tl = isDotCell(left, top);
    const bool tr = isDotCell(right, top);
    const bool bl = isDotCell(left, bottom);
    // Number of clockwise quarter turns from the upright symbol to the window.
    const int turn = tl && tr ? 0 : tr ? 1 : !tl && bl ? 2 : 3;
    const int gw = (turn & 1) == 0 ? width : height;
    const int gh = (turn & 1) == 0 ? height : width;
    if ((gw & 1) == 0 || (gh & 1) != 0) return false;
    auto toWindow = [&](int x, int y, int& wx, int& wy) {
      switch (turn) {
        case 0: wx = left + x; wy = top + y; break;
        case 1: wx = right - y; wy = top + x; break;
        case 2: wx = right - x; wy = bottom - y; break;
        default: wx = left + y; wy = bottom - x; break;
      }
    };
    float* grid = scene_.arena.Array<float>(gw * gh);
    int numDark = 0;
    for (int y = 0; y < gh; ++y) {
      for (int x = 0; x < gw; ++x) {
        int wx;
        int wy;
        toWindow(x, y, wx, wy);
        grid[y * gw + x] = cells[wy * w + wx];
        if (((x + y) & 1) == 0 && grid[y * gw + x] > 0) ++numDark;
      }
    }
    // An edge line has dots: the encoder picks its mask so. Without this check a grid read one
    // line too wide can pass, because a Reed-Solomon codeword stays valid when shifted.
    auto edgeLit = [&](int x, int y, int dx, int dy, int n) {
      int dots = 0;
      int lit = 0;
      for (int k = 0; k < n; ++k, x += dx, y += dy) {
        if (((x + y) & 1) != 0) continue;
        ++dots;
        lit += grid[y * gw + x] > 0 ? 1 : 0;
      }
      return lit >= 2 && lit * 5 >= dots;
    };
    if (!edgeLit(0, 0, 1, 0, gw) || !edgeLit(0, gh - 1, 1, 0, gw)) return false;
    if (!edgeLit(0, 0, 0, 1, gh) || !edgeLit(gw - 1, 0, 0, 1, gh)) return false;
    const float density = static_cast<float>(numDark) / (static_cast<float>(gw * gh) * 0.5f);
    if (density < 0.38f || density > 0.72f) return false;
    for (int mirrored = 0; mirrored < 2; ++mirrored) {
      Symbol symbol;
      if (!DecodeGrid(scene_.arena, {grid, gw, gh}, mirrored != 0, symbol)) continue;
      const float l = static_cast<float>(left) - 0.5f;
      const float t = static_cast<float>(top) - 0.5f;
      const float r = static_cast<float>(right) + 0.5f;
      const float b = static_cast<float>(bottom) + 0.5f;
      // Around the window from its top-left, then started at the symbol's own top-left.
      const PointF around[4] = {map({l, t}), map({r, t}), map({r, b}), map({l, b})};
      for (int k = 0; k < 4; ++k) symbol.corners[k] = around[(k + turn) & 3];
      symbol.columns = gw;
      symbol.rows = gh;
      if (mirrored != 0) {
        Swap(symbol.corners[0], symbol.corners[1]);
        Swap(symbol.corners[2], symbol.corners[3]);
      }
      // A quarter turn of a DotCode is a DotCode too: with an odd height it is drawn with its
      // first dots in the bottom row. Take whichever reading is nearer to upright.
      const PointF across = symbol.corners[1] - symbol.corners[0];
      const PointF turned = symbol.corners[2] - symbol.corners[1];
      if (mirrored == 0 && Rightward(turned) > Rightward(across)) {
        const PointF first = symbol.corners[0];
        for (int k = 0; k < 3; ++k) symbol.corners[k] = symbol.corners[k + 1];
        symbol.corners[3] = first;
        Swap(symbol.columns, symbol.rows);
      }
      symbol.isMirrored = mirrored != 0;
      symbol.isInverted = inverted_;
      scene_.Add(symbol);
      return true;
    }
    return false;
  }

  /// How far a direction points right once the image is upright.
  float Rightward(PointF d) const {
    switch (scene_.options.rotation) {
      case 90: return -d.y;
      case 180: return -d.x;
      case 270: return d.y;
      default: return d.x;
    }
  }

  static constexpr int kPatch = 24;
  int PatchOf(PointF p) const {
    return static_cast<int>(p.y) / kPatch * patchColumns_ + static_cast<int>(p.x) / kPatch;
  }

  Scene& scene_;
  const BlobIndex& blobs_;
  bool spots_;
  float sign_;
  bool inverted_;
  Vec<Node> nodes_;
  /// 0 free, 1 not a dot, 2 already on a grid.
  uint8_t* used_;
  /// How many seeds failed in each patch of the image.
  uint8_t* patches_;
  int patchColumns_;
  int numFullGrids_ = 0;
};

} // namespace

void ReadDotCodes(Scene& scene) {
  const int before = scene.out.size();
  Detector(scene, *scene.dark, false, false).Run();
  if (scene.light != nullptr) Detector(scene, *scene.light, true, false).Run();
  if (scene.out.size() > before) return;
  // Small or blurred dots run together and leave no separate blobs.
  Vec<Blob> dark(scene.arena, 4096);
  Vec<Blob> light(scene.arena, 4096);
  FindSpots(scene.arena, scene.level, dark, scene.light != nullptr ? &light : nullptr);
  const BlobIndex darkIndex(scene.arena, dark, scene.level.width, scene.level.height);
  Detector(scene, darkIndex, false, true).Run();
  if (scene.light != nullptr && scene.out.size() == before) {
    const BlobIndex lightIndex(scene.arena, light, scene.level.width, scene.level.height);
    Detector(scene, lightIndex, true, true).Run();
  }
}

} // namespace jackalope
