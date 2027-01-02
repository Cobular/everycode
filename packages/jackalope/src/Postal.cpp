// SPDX-License-Identifier: AGPL-3.0-or-later
//
// The 4-state postal codes: USPS Intelligent Mail, Royal Mail (RM4SCC), KIX, Australia Post
// and Japan Post. All are one row of thin, evenly spaced bars that share a middle part (the
// tracker) and may reach up, down or both. The detector strings evenly spaced bars together
// at any angle, fits the four lines their ends lie on, and hands each symbology the row of
// bars, read both ways up.

#include "Detail.hpp"
#include "ReedSolomon.hpp"
#include "Tables.hpp"

namespace jackalope {

namespace {

constexpr BinaryField<64, 0x43> kField64;

constexpr int kMaxBars = 168;
constexpr int kMinBars = 22;

/// A row of bars as read from left to right.
struct Row {
  int count;
  /// Nothing is printed beside the row for two characters' width.
  bool isolated;
  /// Bit 1: reaches up, bit 0: reaches down.
  uint8_t bars[kMaxBars];
  /// The same bits, set where the image left that in doubt.
  uint8_t doubts[kMaxBars];
  bool Up(int i) const { return (bars[i] & 2) != 0; }
  bool Down(int i) const { return (bars[i] & 1) != 0; }
};
constexpr int kDescender = 1, kAscender = 2, kFull = 3;

void SetIdentifier(Symbol& out) {
  // None of these has an AIM identifier of its own; X0 is the one for "other".
  out.identifier[0] = ']';
  out.identifier[1] = 'X';
  out.identifier[2] = '0';
}

// --- USPS Intelligent Mail (USPS-B-3200) ---

/// Codeword for each 13-bit character, or -1.
const int16_t* ImbCharacters(Arena& arena) {
  int16_t* values = arena.Array<int16_t>(8192);
  for (int i = 0; i < 8192; ++i) values[i] = -1;
  auto fill = [&](int ones, int base, int size) {
    int low = base;
    int high = base + size - 1;
    for (int v = 0; v < 8192; ++v) {
      if (__builtin_popcount(static_cast<unsigned>(v)) != ones) continue;
      int reverse = 0;
      for (int b = 0; b < 13; ++b) reverse |= (v >> b & 1) << (12 - b);
      if (reverse < v) continue;
      if (reverse == v) {
        values[v] = static_cast<int16_t>(high--);
      } else {
        values[v] = static_cast<int16_t>(low++);
        values[reverse] = static_cast<int16_t>(low++);
      }
    }
  };
  fill(5, 0, 1287);
  fill(2, 1287, 78);
  return values;
}

int ImbChecksum(const uint8_t data[13]) {
  int crc = 0x7FF;
  for (int i = 0; i < 13; ++i) {
    int byte = data[i] << (i == 0 ? 5 : 3);
    for (int b = i == 0 ? 2 : 0; b < 8; ++b) {
      crc = ((crc ^ byte) & 0x400) != 0 ? (crc << 1) ^ 0xF35 : crc << 1;
      crc &= 0x7FF;
      byte <<= 1;
    }
  }
  return crc;
}

/// Turns ten characters into the 20 to 31 digits they stand for.
bool DecodeImbCharacters(const int16_t* values, const int characters[10], uint8_t digits[31], int& numDigits) {
  int checksum = 0;
  int codewords[10];
  for (int i = 0; i < 10; ++i) {
    int c = characters[i];
    if (values[c] < 0) {
      c ^= 0x1FFF;
      checksum |= 1 << i;
    }
    if (values[c] < 0) return false;
    codewords[i] = values[c];
  }
  if (codewords[0] >= 659) {
    codewords[0] -= 659;
    checksum |= 1 << 10;
  }
  if (codewords[0] >= 659 || (codewords[9] & 1) != 0 || codewords[9] >= 2 * 636) return false;
  codewords[9] /= 2;

  uint8_t number[13] = {};
  auto multiplyAdd = [&](int factor, int add) {
    for (int i = 12; i >= 0; --i) {
      add += number[i] * factor;
      number[i] = static_cast<uint8_t>(add);
      add >>= 8;
    }
  };
  for (int i = 0; i < 10; ++i) multiplyAdd(i == 9 ? 636 : 1365, codewords[i]);
  if (number[0] > 0x3F || ImbChecksum(number) != checksum) return false;

  auto divide = [&](int divisor) {
    int rest = 0;
    for (uint8_t& n : number) {
      rest = rest << 8 | n;
      n = static_cast<uint8_t>(rest / divisor);
      rest %= divisor;
    }
    return rest;
  };
  for (int i = 19; i >= 0; --i) digits[i] = static_cast<uint8_t>(divide(i == 1 ? 5 : 10));
  uint64_t routing = 0;
  for (int i = 0; i < 13; ++i) {
    if (routing >> 48 != 0) return false;
    routing = routing << 8 | number[i];
  }
  int length = 0;
  constexpr uint64_t kZip = 100000, kZip4 = 1000000000, kDelivery = 100000000000;
  if (routing > kZip + kZip4) {
    routing -= kZip + kZip4 + 1;
    length = 11;
    if (routing >= kDelivery) return false;
  } else if (routing > kZip) {
    routing -= kZip + 1;
    length = 9;
  } else if (routing > 0) {
    routing -= 1;
    length = 5;
  }
  for (int i = length - 1; i >= 0; --i) {
    digits[20 + i] = static_cast<uint8_t>(routing % 10);
    routing /= 10;
  }
  numDigits = 20 + length;
  return true;
}

bool DecodeImb(Arena& arena, const Row& row, TextBuilder& text, Symbol& out) {
  if (row.count != 65) return false;
  int characters[10] = {};
  for (int i = 0; i < 65; ++i) {
    const auto& b = kImbBars[i];
    if (row.Down(i)) characters[b[0]] |= 1 << b[1];
    if (row.Up(i)) characters[b[2]] |= 1 << b[3];
  }
  const int16_t* values = ImbCharacters(arena);
  uint8_t digits[31];
  int count = 0;
  int bad = -1;
  int numBad = 0;
  for (int i = 0; i < 10; ++i) {
    if (values[characters[i]] >= 0 || values[characters[i] ^ 0x1FFF] >= 0) continue;
    bad = i;
    ++numBad;
  }
  if (numBad > 1) return false;
  if (numBad == 1) {
    // One misread bar end spoils one character. Only ends that were in doubt may be changed,
    // and only one such change may fit: the 11-bit checksum alone lets too much through.
    int doubts = 0;
    for (int i = 0; i < 65; ++i) {
      const auto& b = kImbBars[i];
      if (b[0] == bad && (row.doubts[i] & 1) != 0) doubts |= 1 << b[1];
      if (b[2] == bad && (row.doubts[i] & 2) != 0) doubts |= 1 << b[3];
    }
    int fits = 0;
    for (int b = 0; b < 13; ++b) {
      if ((doubts >> b & 1) == 0) continue;
      uint8_t trial[31];
      int trialCount = 0;
      characters[bad] ^= 1 << b;
      if (DecodeImbCharacters(values, characters, trial, trialCount)) {
        ++fits;
        count = trialCount;
        for (int i = 0; i < count; ++i) digits[i] = trial[i];
      }
      characters[bad] ^= 1 << b;
    }
    if (fits != 1) return false;
    out.corrected = 1;
  } else if (!DecodeImbCharacters(values, characters, digits, count)) {
    return false;
  }
  for (int i = 0; i < count; ++i) text.Byte('0' + digits[i]);
  out.format = kUspsImb;
  return true;
}

// --- Royal Mail 4-State and KIX ---

/// Position of the two set bits among four, in the order the character grid uses.
int PairIndex(int bits) {
  switch (bits) {
    case 0b1100: return 0;
    case 0b0011: return 1;
    case 0b0101: return 2;
    case 0b0110: return 3;
    case 0b1001: return 4;
    case 0b1010: return 5;
    default: return -1;
  }
}

/// Grid position (6 * ascenders + descenders) of the character at bar i, or -1.
int RoyalMailCharacter(const Row& row, int i) {
  int up = 0;
  int down = 0;
  for (int k = 0; k < 4; ++k) {
    up = up << 1 | (row.Up(i + k) ? 1 : 0);
    down = down << 1 | (row.Down(i + k) ? 1 : 0);
  }
  const int a = PairIndex(up);
  const int d = PairIndex(down);
  return a < 0 || d < 0 ? -1 : 6 * a + d;
}

bool DecodeRoyalMail(const Row& row, TextBuilder& text, Symbol& out) {
  const int n = row.count;
  if ((n - 2) % 4 != 0 || n < 22 || row.bars[0] != kAscender || row.bars[n - 1] != kFull) return false;
  int rows = 0;
  int columns = 0;
  for (int i = 1; i < n - 1; i += 4) {
    const int c = RoyalMailCharacter(row, i);
    if (c < 0) return false;
    if (i + 4 < n - 1) {
      rows += c / 6;
      columns += c % 6;
      text.Byte(kRoyalMailGrid[c]);
    } else if (c != rows % 6 * 6 + columns % 6) {
      return false;
    }
  }
  out.format = kRoyalMail;
  return true;
}

/// KIX has no check character and no start or stop, so only text that is a Dutch address is
/// accepted: 1234AB, a house number, and optionally X and an addition.
bool DecodeKix(const Row& row, TextBuilder& text, Symbol& out) {
  const int n = row.count;
  if (!row.isolated || n % 4 != 0 || n < 28 || n > 72) return false;
  char chars[18];
  for (int i = 0; i < n; i += 4) {
    const int c = RoyalMailCharacter(row, i);
    if (c < 0) return false;
    chars[i / 4] = kRoyalMailGrid[c];
  }
  auto isDigit = [&](int i) { return chars[i] >= '0' && chars[i] <= '9'; };
  for (int i = 0; i < 6; ++i) {
    if (isDigit(i) != (i < 4)) return false;
  }
  if (chars[0] == '0') return false;
  for (int i = 0; i < n / 4; ++i) text.Byte(chars[i]);
  out.format = kKix;
  return true;
}

// --- Australia Post ---

bool DecodeAusPost(const Row& row, TextBuilder& text, Symbol& out) {
  const int n = row.count;
  if (n != 37 && n != 52 && n != 67) return false;
  // The specification numbers the bars 0 full, 1 ascender, 2 descender, 3 tracker.
  constexpr uint8_t kStates[4] = {3, 2, 1, 0};
  uint8_t bars[67];
  for (int i = 0; i < n; ++i) bars[i] = kStates[row.bars[i]];
  if (bars[0] != 1 || bars[1] != 3 || bars[n - 2] != 1 || bars[n - 1] != 3) return false;

  const int symbols = (n - 4) / 3;
  uint8_t codeword[21];
  for (int i = 0; i < symbols; ++i) {
    const uint8_t* b = bars + 2 + 3 * i;
    codeword[i] = static_cast<uint8_t>(b[0] << 4 | b[1] << 2 | b[2]);
  }
  const int fixed = CorrectErrors(kField64, codeword, symbols, 4, nullptr, 0);
  if (fixed < 0 || fixed > 1) return false;
  for (int i = 0; i < symbols; ++i) {
    uint8_t* b = bars + 2 + 3 * i;
    b[0] = codeword[i] >> 4;
    b[1] = codeword[i] >> 2 & 3;
    b[2] = codeword[i] & 3;
  }
  auto digit = [&](int at) {
    const int pair = bars[at] << 2 | bars[at + 1];
    for (int d = 0; d < 10; ++d) {
      if (kAusPostDigits[d] == pair) return d;
    }
    return -1;
  };
  int fcc = 0;
  for (int i = 0; i < 10; ++i) {
    const int d = digit(2 + 2 * i);
    if (d < 0) return false;
    if (i < 2) fcc = fcc * 10 + d;
    text.Byte('0' + d);
  }
  const int expected = fcc == 59 ? 52 : fcc == 62 || fcc == 44 ? 67 : 37;
  const bool known = fcc == 11 || fcc == 45 || fcc == 87 || fcc == 92 || fcc == 59 || fcc == 62 || fcc == 44;
  if (!known || expected != n) return false;

  // Customer information: digits at two bars each or characters at three. The symbol does not
  // say which, so it is digits only if every pair of bars is one.
  const int start = 22;
  int end = n - 14;
  while (end > start && bars[end - 1] == 3) --end;
  int numbers = 0;
  const int pairs = (end - start + 1) / 2;
  while (numbers < pairs && digit(start + 2 * numbers) >= 0) ++numbers;
  if (pairs > 0 && numbers == pairs) {
    for (int i = 0; i < pairs; ++i) text.Byte('0' + digit(start + 2 * i));
    out.numericCustomerInfo = true;
  } else {
    for (int at = start; at < end && at + 3 <= n - 14; at += 3) {
      const int code = bars[at] << 4 | bars[at + 1] << 2 | bars[at + 2];
      for (int c = 0; c < 64; ++c) {
        if (kAusPostCharacters[c] == code) text.Byte(kAusPostText[c]);
      }
    }
  }
  out.corrected = fixed;
  out.format = kAusPost;
  return true;
}

// --- Japan Post ---

bool DecodeJapanPost(const Row& row, TextBuilder& text, Symbol& out) {
  if (row.count != 67) return false;
  const uint8_t* b = row.bars;
  if (b[0] != kFull || b[1] != kDescender || b[65] != kDescender || b[66] != kFull) return false;
  int values[21];
  int sum = 0;
  for (int i = 0; i < 21; ++i) {
    const int code = b[2 + 3 * i] << 4 | b[3 + 3 * i] << 2 | b[4 + 3 * i];
    values[i] = -1;
    for (int v = 0; v < 19; ++v) {
      if (kJapanPostCodes[v] == code) values[i] = v;
    }
    if (values[i] < 0) return false;
    sum += values[i];
  }
  if (sum % 19 != 0) return false;
  constexpr int kHyphen = 10, kLetters = 11, kFiller = 14;
  for (int i = 0; i < 20; ++i) {
    const int v = values[i];
    if (i < 7 && v > 9) return false;
    if (v < 10) {
      text.Byte('0' + v);
    } else if (v == kHyphen) {
      text.Byte('-');
    } else if (v < kFiller) {
      // CC1-CC3 and a digit make a letter.
      if (++i == 20 || values[i] > 9) return false;
      const int letter = (v - kLetters) * 10 + values[i];
      if (letter > 25) return false;
      text.Byte('A' + letter);
    } else {
      // The rest is filler.
      for (; i < 20; ++i) {
        if (values[i] != kFiller) return false;
      }
    }
  }
  out.format = kJapanPost;
  return true;
}

// --- Image to bars ---

struct Link {
  /// -1 where a bar is missing from the chain.
  int blob;
  PointF center;
};

/// y = a + b * x.
struct Line {
  float a = 0;
  float b = 0;
  float At(float x) const { return a + b * x; }
};

class Detector {
 public:
  explicit Detector(Scene& scene)
      : scene_(scene), blobs_(*scene.dark), used_(scene.arena.Array<uint8_t>(blobs_.size())),
        before_(scene.arena, kMaxBars), after_(scene.arena, kMaxBars) {
    for (int i = 0; i < blobs_.size(); ++i) used_[i] = IsBar(blobs_[i]) ? 0 : 1;
  }

  void Run() {
    for (int i = 0; i < blobs_.size() && !scene_.Full(); ++i) {
      const Blob& seed = blobs_[i];
      if (used_[i] != 0 || seed.length < 2.3f * seed.width) continue;
      if (Chain(i) >= kMinBars) {
        ReadChain();
        continue;
      }
      // Not a row from here; its bars may still be part of one found from another seed.
      for (const Link& l : before_) Release(l);
      for (const Link& l : after_) Release(l);
    }
  }

 private:
  /// Short bars are not told from dots here: blur can make a tracker as wide as it is high.
  static bool IsBar(const Blob& b) { return b.length >= 2.5f && b.solidity > 0.75f && b.length < 40 * b.width; }

  /// Size of a blob measured along a unit vector.
  static float Extent(const Blob& b, PointF direction) {
    const float c = Dot(b.axis, direction) * b.length;
    const float s = Cross(b.axis, direction) * b.width;
    return Sqrt(c * c + s * s);
  }

  void Release(const Link& l) {
    if (l.blob >= 0) used_[l.blob] = 0;
  }

  /// Follows evenly spaced bars from a seed to both sides. Returns how many there are.
  int Chain(int seed) {
    const Blob& first = blobs_[seed];
    height_ = first.length;
    down_ = first.axis;
    // Nearest bar beside the seed, on either side.
    PointF step;
    float nearest = 1e9f;
    blobs_.ForEachNear(first.center, 4.5f * first.width + 2, [&](int i) {
      if (i == seed || used_[i] != 0 || !Alike(first, blobs_[i])) return;
      const PointF d = blobs_[i].center - first.center;
      const float aside = Cross(d, down_);
      if (Abs(aside) < 1.35f * first.width || Abs(aside) >= nearest) return;
      // Next to a tracker as high as the seed, an ascender's centre is half a tracker or more off.
      if (Abs(Dot(d, down_)) > 0.9f * height_) return;
      nearest = Abs(aside);
      // Perpendicular to the bars: the centres themselves go up and down.
      step = PointF{down_.y, -down_.x} * aside;
    });
    after_.clear();
    before_.clear();
    if (nearest > 4.4f * first.width) return 0;

    used_[seed] = 2;
    after_.push({seed, first.center});
    Follow(after_, step);
    before_.push({seed, first.center});
    if (after_.size() > 4) step = (after_[Min(after_.size() - 1, 10)].center - first.center) * (1 / static_cast<float>(Min(after_.size() - 1, 10)));
    Follow(before_, step * -1.0f);
    return before_.size() + after_.size() - 1;
  }

  static bool Alike(const Blob& a, const Blob& b) {
    if (a.width > 2.2f * b.width + 0.5f || b.width > 2.2f * a.width + 0.5f) return false;
    if (a.length > 6 * b.length || b.length > 6 * a.length) return false;
    // A short bar's direction means little.
    if (a.length < 1.8f * a.width || b.length < 1.8f * b.width) return true;
    const float slack = a.length > 3 * a.width && b.length > 3 * b.width ? 0.22f : 0.5f;
    return Abs(Cross(a.axis, b.axis)) < slack;
  }

  void Follow(Vec<Link>& chain, PointF step) {
    int missing = 0;
    int lastMissing = 0;
    // Where the middle of the row is, across it, relative to the last bar.
    float middle = 0;
    // Seen at an angle, the bars lean more and more from one end of the row to the other.
    PointF down = down_;
    while (chain.size() < kMaxBars) {
      const Link last = chain[chain.size() - 1];
      const Blob& reference = blobs_[last.blob >= 0 ? last.blob : chain[0].blob];
      const float cross = Cross(step, down);
      if (Abs(cross) < 0.3f * Length(step)) return;
      const PointF expected = last.center + step + down * (middle * 0.5f);
      // Centres differ by up to 3/8 of the full height, which a few short bars do not show yet.
      const float tolerance = (chain.size() < 6 ? 0.9f : 0.42f) * height_;
      // Even the shortest bars are over a quarter of the height around them; specks are not.
      float shortest = 0;
      for (int k = chain.size() < 6 ? chain.size() : Max(0, chain.size() - 14); k < chain.size(); ++k) {
        if (chain[k].blob >= 0) shortest = Max(shortest, 0.19f * blobs_[chain[k].blob].length);
      }
      int best = -1;
      float bestError = 0.34f;
      float bestAcross = 0;
      blobs_.ForEachNear(expected, 0.55f * height_ + 0.4f * Length(step), [&](int i) {
        if (used_[i] != 0 || !Alike(reference, blobs_[i])) return;
        if (blobs_[i].length < shortest) return;
        const PointF d = blobs_[i].center - last.center;
        const float along = Cross(d, down) / cross;
        const float across = Cross(step, d) / cross;
        if (Abs(across - middle) > tolerance) return;
        const float error = Abs(along - 1);
        if (error >= bestError) return;
        bestError = error;
        bestAcross = across;
        best = i;
      });
      if (best < 0) {
        // A few bars may be smudged or run together; carry on if the next one is in its place.
        if (lastMissing >= 3 || missing >= 12 || chain.size() < 6) break;
        ++missing;
        ++lastMissing;
        chain.push({-1, last.center + step + down * middle});
        middle = 0;
        continue;
      }
      lastMissing = 0;
      used_[best] = 2;
      const Blob& found = blobs_[best];
      height_ = Max(height_, found.length);
      if (found.length > 3 * found.width) {
        const PointF mean = down * 3.0f + (Dot(found.axis, down) > 0 ? found.axis : found.axis * -1.0f);
        down = mean * (1 / Length(mean));
      }
      // Running mean of the centres, kept relative to the last bar.
      middle = (middle - bestAcross) * (1 - 1 / static_cast<float>(Min(chain.size() + 1, 12)));
      chain.push({best, found.center});
      Refine(chain, step);
    }
    for (; lastMissing > 0; --lastMissing) chain.pop();
  }

  /// Direction and spacing from the last bars, by least squares.
  static void Refine(const Vec<Link>& chain, PointF& step) {
    const int n = Min(chain.size(), 14);
    if (n < 6) {
      // Too few for a direction; only keep the spacing.
      return;
    }
    const int start = chain.size() - n;
    PointF sum;
    const float mid = static_cast<float>(n - 1) * 0.5f;
    float squares = 0;
    for (int i = 0; i < n; ++i) {
      const float x = static_cast<float>(i) - mid;
      sum = sum + chain[start + i].center * x;
      squares += x * x;
    }
    step = sum * (1 / squares);
  }

  /// One line through the points for which use(i) holds; false with fewer than three.
  template <typename Use>
  static bool FitLine(const float* x, const float* y, int n, Use&& use, Line& out) {
    double s = 0, sx = 0, sy = 0, sxx = 0, sxy = 0;
    for (int i = 0; i < n; ++i) {
      if (!use(i)) continue;
      s += 1;
      sx += x[i];
      sy += y[i];
      sxx += static_cast<double>(x[i]) * x[i];
      sxy += static_cast<double>(x[i]) * y[i];
    }
    const double det = s * sxx - sx * sx;
    if (s < 3 || det < 1e-3 * s) return false;
    out.b = static_cast<float>((s * sxy - sx * sy) / det);
    out.a = static_cast<float>((sy - out.b * sx) / s);
    return true;
  }

  /// Splits bar ends into the near line (tracker) and the far line (ascenders or descenders).
  /// `y` grows away from the middle of the row. False unless the ends form two clear lines.
  bool SplitEnds(const float* x, const float* y, const bool* known, int n, bool* isFar, bool* inDoubt, Line& near,
                 Line& far) const {
    // Compare each bar with its surroundings first, where the row may be seen at an angle.
    constexpr int kWindow = 9;
    uint8_t sure[kMaxBars];
    for (int i = 0; i < n; ++i) {
      float lo = 1e9f;
      float hi = -1e9f;
      for (int k = Max(0, i - kWindow); k <= Min(n - 1, i + kWindow); ++k) {
        if (!known[k]) continue;
        lo = Min(lo, y[k]);
        hi = Max(hi, y[k]);
      }
      sure[i] = known[i] && hi - lo > 0.2f * height_ ? 1 : 0;
      isFar[i] = y[i] > (lo + hi) * 0.5f;
    }
    for (int round = 0; round < 4; ++round) {
      auto useNear = [&](int i) { return sure[i] != 0 && !isFar[i]; };
      auto useFar = [&](int i) { return sure[i] != 0 && isFar[i]; };
      if (!FitLine(x, y, n, useNear, near) || !FitLine(x, y, n, useFar, far)) return false;
      for (int i = 0; i < n; ++i) {
        if (!known[i]) continue;
        sure[i] = 1;
        isFar[i] = 2 * y[i] > near.At(x[i]) + far.At(x[i]);
      }
    }
    int unclear = 0;
    for (int i = 0; i < n; ++i) {
      inDoubt[i] = !known[i];
      if (!known[i]) continue;
      const float gap = far.At(x[i]) - near.At(x[i]);
      if (gap < 0.14f * height_) return false;
      const float off = Abs(y[i] - (isFar[i] ? far : near).At(x[i]));
      unclear += off > 0.33f * gap ? 1 : 0;
      inDoubt[i] = off > 0.25f * gap;
    }
    return unclear * 12 <= n;
  }

  void ReadChain() {
    // From one end to the other, left to right when the symbol is upright.
    const int n = before_.size() + after_.size() - 1;
    if (n < kMinBars || n > kMaxBars) return;
    Link links[kMaxBars];
    int count = 0;
    for (int i = before_.size() - 1; i > 0; --i) links[count++] = before_[i];
    for (const Link& l : after_) links[count++] = l;
    PointF along = links[n - 1].center - links[0].center;
    if (along.x < 0) {
      for (int i = 0; i < n / 2; ++i) Swap(links[i], links[n - 1 - i]);
      along = along * -1.0f;
    }
    along = along * (1 / Length(along));
    // The direction of the bars, averaged over the long ones, pointing down the page when
    // the row runs to the right.
    PointF down;
    for (const Link& l : links) {
      if (&l - links >= n) break;
      if (l.blob < 0) continue;
      const Blob& b = blobs_[l.blob];
      if (b.length < 2.5f * b.width) continue;
      const PointF axis = Cross(along, b.axis) > 0 ? b.axis : b.axis * -1.0f;
      down = down + axis * (b.length * b.length);
    }
    if (Length(down) == 0) return;
    down = down * (1 / Length(down));
    const float cross = Cross(along, down);
    if (cross < 0.5f) return;

    // Coordinates along the row and across it.
    const PointF origin = links[0].center;
    float x[kMaxBars];
    float up[kMaxBars];
    float low[kMaxBars];
    bool known[kMaxBars];
    for (int i = 0; i < n; ++i) {
      const PointF d = links[i].center - origin;
      x[i] = Cross(d, down) / cross;
      const float y = Cross(along, d) / cross;
      const float half = links[i].blob < 0 ? 0 : Extent(blobs_[links[i].blob], down) * 0.5f;
      known[i] = links[i].blob >= 0;
      up[i] = half - y;
      low[i] = y + half;
    }
    bool isUp[kMaxBars];
    bool isDown[kMaxBars];
    bool upDoubt[kMaxBars];
    bool downDoubt[kMaxBars];
    Line nearUp, farUp, nearDown, farDown;
    if (!SplitEnds(x, up, known, n, isUp, upDoubt, nearUp, farUp)) return;
    if (!SplitEnds(x, low, known, n, isDown, downDoubt, nearDown, farDown)) return;
    const float middle = x[n / 2];
    const float above = farUp.At(middle) - nearUp.At(middle);
    const float below = farDown.At(middle) - nearDown.At(middle);
    const float tracker = nearUp.At(middle) + nearDown.At(middle);
    if (above > 1.8f * below || below > 1.8f * above) return;
    if (tracker < 0.25f * (above + below) * 0.5f || tracker > 2.2f * (above + below) * 0.5f) return;

    auto toImage = [&](float px, float py) { return origin + along * px + down * py; };
    Row row;
    row.count = n;
    for (int i = 0; i < n; ++i) {
      if (!known[i]) {
        // Look at the image where the bar should be.
        auto isDark = [&](float from, float to) {
          float sum = 0;
          for (int k = 1; k <= 3; ++k) {
            sum += scene_.level.Darkness(toImage(x[i], from + (to - from) * static_cast<float>(k) * 0.25f));
          }
          return sum > 0;
        };
        isUp[i] = isDark(-nearUp.At(x[i]), -farUp.At(x[i]));
        isDown[i] = isDark(nearDown.At(x[i]), farDown.At(x[i]));
      }
      row.bars[i] = static_cast<uint8_t>((isUp[i] ? kAscender : 0) | (isDown[i] ? kDescender : 0));
      row.doubts[i] = static_cast<uint8_t>((upDoubt[i] ? kAscender : 0) | (downDoubt[i] ? kDescender : 0));
    }
    row.isolated = true;
    const float pitch = (x[n - 1] - x[0]) / static_cast<float>(n - 1);
    for (int k = 0; k < 80 && row.isolated; ++k) {
      const float away = pitch * (0.7f + 0.2f * static_cast<float>(k / 2));
      const float at = (k & 1) == 0 ? x[0] - away : x[n - 1] + away;
      const PointF p = toImage(at, (nearDown.At(at) - nearUp.At(at)) * 0.5f);
      // Cut off by the edge of the image: there may be more of it.
      if (!scene_.level.Contains(p)) {
        row.isolated = away > 2 * pitch;
      } else if (scene_.level.Darkness(p) + scene_.level.Darkness(p + down * (0.15f * tracker)) +
                     scene_.level.Darkness(p - down * (0.15f * tracker)) >
                 0) {
        row.isolated = false;
      }
    }
    // Bars in between mean that the chain stepped over some.
    int between = 0;
    for (int i = 0; i + 1 < n; ++i) {
      const float at = (x[i] + x[i + 1]) * 0.5f;
      const PointF p = toImage(at, (nearDown.At(at) - nearUp.At(at)) * 0.5f);
      between += scene_.level.Darkness(p) > 0 ? 1 : 0;
    }
    if (between * 4 > n) return;
    Row turned;
    turned.count = n;
    turned.isolated = row.isolated;
    for (int i = 0; i < n; ++i) {
      const uint8_t b = row.bars[n - 1 - i];
      const uint8_t d = row.doubts[n - 1 - i];
      turned.bars[i] = static_cast<uint8_t>((b & 1) << 1 | b >> 1);
      turned.doubts[i] = static_cast<uint8_t>((d & 1) << 1 | d >> 1);
    }

    Symbol symbol;
    TextBuilder text(scene_.arena);
    int turn = 0;
    if (!Decode(row, text, symbol)) {
      turn = 2;
      symbol = Symbol{};
      text = TextBuilder(scene_.arena);
      if (!Decode(turned, text, symbol)) return;
    }
    text.MoveTo(symbol);
    SetIdentifier(symbol);
    symbol.rows = 1;
    symbol.columns = n;
    const float halfBar = pitch * 0.22f;
    const float l = x[0] - halfBar;
    const float r = x[n - 1] + halfBar;
    const PointF corners[4] = {toImage(l, -farUp.At(l)), toImage(r, -farUp.At(r)), toImage(r, farDown.At(r)),
                               toImage(l, farDown.At(l))};
    for (int i = 0; i < 4; ++i) symbol.corners[i] = corners[(i + turn) & 3];
    scene_.Add(symbol);
  }

  bool Decode(const Row& row, TextBuilder& text, Symbol& out) const {
    const uint32_t formats = scene_.options.formats;
    if ((formats & kUspsImb) != 0 && DecodeImb(scene_.arena, row, text, out)) return true;
    auto attempt = [&](Format format, auto decode) {
      if ((formats & format) == 0) return false;
      text = TextBuilder(scene_.arena);
      out = Symbol{};
      return decode(row, text, out);
    };
    return attempt(kRoyalMail, DecodeRoyalMail) || attempt(kAusPost, DecodeAusPost) ||
           attempt(kJapanPost, DecodeJapanPost) || attempt(kKix, DecodeKix);
  }

  Scene& scene_;
  const BlobIndex& blobs_;
  /// 0 free, 1 not a bar, 2 already in a chain.
  uint8_t* used_;
  /// The chain to either side of the seed; both start with the seed.
  Vec<Link> before_;
  Vec<Link> after_;
  PointF down_;
  /// Length of the longest bar in the chain so far.
  float height_ = 0;
};

} // namespace

void ReadPostal(Scene& scene) { Detector(scene).Run(); }

} // namespace jackalope
