// SPDX-License-Identifier: AGPL-3.0-or-later
//
// What the readers share besides the image stage: results, text collection and geometry.

#pragma once

#include "Image.hpp"

namespace jackalope {

/// Everything a reader needs to look at one size of the image.
struct Scene {
  Arena& arena;
  const Level& level;
  const BlobIndex* dark;
  /// Null unless inverted symbols are wanted.
  const BlobIndex* light;
  const Options& options;
  Vec<Symbol>& out;

  bool Full() const { return out.size() >= options.maxSymbols; }
  /// True when a symbol already found covers `p` (level coordinates).
  bool Covered(PointF p) const;
  /// Adds a symbol whose corners are in level coordinates, unless it was already found.
  void Add(Symbol symbol);
};

void ReadDotCodes(Scene& scene);
void ReadHanXin(Scene& scene);
void ReadPostal(Scene& scene);

/// ECI numbers of the encodings the readers assume by themselves.
constexpr int kEciLatin1 = 3;
constexpr int kEciUtf8 = 26;
constexpr int kEciGb18030 = 32;
constexpr int kEciBinary = 899;

/// Collects decoded bytes and the places where their encoding changes.
class TextBuilder {
 public:
  explicit TextBuilder(Arena& arena) : bytes_(arena, 128), spans_(arena, 8) {}
  void Byte(int b) { bytes_.push(static_cast<uint8_t>(b)); }
  void Text(const char* s) {
    while (*s != 0) Byte(*s++);
  }
  void TwoDigits(int v) {
    Byte('0' + v / 10);
    Byte('0' + v % 10);
  }
  /// Bytes from here on are in `eci`.
  void Eci(int eci, bool isExplicit) {
    if (!spans_.empty() && spans_[spans_.size() - 1].start == bytes_.size()) spans_.pop();
    spans_.push({eci, bytes_.size(), isExplicit});
    hasEci_ = hasEci_ || isExplicit;
  }
  bool hasEci() const { return hasEci_; }
  int size() const { return bytes_.size(); }
  /// Labels text that came without an ECI: UTF-8 if it may be and is, else `fallback`, or
  /// binary if the bytes cannot be that either.
  void GuessEncoding(int fallback, bool mayBeUtf8 = true);
  void MoveTo(Symbol& s) const {
    s.bytes = bytes_.data();
    s.numBytes = bytes_.size();
    s.spans = spans_.data();
    s.numSpans = spans_.size();
  }

 private:
  Vec<uint8_t> bytes_;
  Vec<EciSpan> spans_;
  bool hasEci_ = false;
};

/// Plane projective transform.
struct Homography {
  float m[9] = {1, 0, 0, 0, 1, 0, 0, 0, 1};
  PointF operator()(PointF p) const {
    const float w = m[6] * p.x + m[7] * p.y + m[8];
    const float inverse = w != 0 ? 1 / w : 0;
    return {(m[0] * p.x + m[1] * p.y + m[2]) * inverse, (m[3] * p.x + m[4] * p.y + m[5]) * inverse};
  }
};

/// Least-squares fit through n >= 4 point pairs. False when they do not determine one.
bool FitHomography(const PointF* from, const PointF* to, int n, Homography& out);

} // namespace jackalope
