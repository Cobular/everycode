// SPDX-License-Identifier: AGPL-3.0-or-later
//
// The image work every reader shares: a local threshold, and one pass that turns the image
// into blobs (connected shapes) with the moments needed to tell dots, bars and corners apart.

#pragma once

#include "Core.hpp"

namespace jackalope {

/// One size of the image, with a black point per 8x8 block.
struct Level {
  const uint8_t* pixels = nullptr;
  int width = 0;
  int height = 0;
  int stride = 0;
  const uint8_t* blackPoints = nullptr;
  int blockColumns = 0;
  /// Standard deviation of the noise.
  float noise = 0;
  /// Multiply level coordinates by this to get image coordinates.
  float scale = 1;

  bool Contains(PointF p) const {
    return p.x >= 0.5f && p.y >= 0.5f && p.x < static_cast<float>(width) - 0.5f &&
           p.y < static_cast<float>(height) - 0.5f;
  }
  /// How far below (positive, dark) or above the local black point the image is at `p`.
  /// Pixel centres are at half-integer coordinates. 0 outside the image.
  float Darkness(PointF p) const {
    if (!Contains(p)) return 0;
    const float fx = p.x - 0.5f;
    const float fy = p.y - 0.5f;
    const int x = static_cast<int>(fx);
    const int y = static_cast<int>(fy);
    const float ax = fx - static_cast<float>(x);
    const float ay = fy - static_cast<float>(y);
    const uint8_t* row = pixels + static_cast<ptrdiff_t>(y) * stride + x;
    const uint8_t* next = y + 1 < height ? row + stride : row;
    const int dx = x + 1 < width ? 1 : 0;
    const float top = static_cast<float>(row[0]) * (1 - ax) + static_cast<float>(row[dx]) * ax;
    const float bottom = static_cast<float>(next[0]) * (1 - ax) + static_cast<float>(next[dx]) * ax;
    const int black = blackPoints[(y >> 3) * blockColumns + (x >> 3)];
    return static_cast<float>(black) + 0.5f - (top * (1 - ay) + bottom * ay);
  }
};

/// A connected shape of one colour, described by its first and second moments.
struct Blob {
  PointF center;
  float area;
  /// Side lengths of the rectangle with the same moments: length >= width.
  float length;
  float width;
  /// Unit vector along the long side.
  PointF axis;
  /// area / (length * width): 1 for a solid rectangle, 1.05 for a disc, lower for an L.
  float solidity;
};

/// The blobs of one colour that could be part of a symbol, in a grid for fast look-ups.
class BlobIndex {
 public:
  BlobIndex(Arena& arena, const Vec<Blob>& blobs, int width, int height);

  int size() const { return count_; }
  const Blob& operator[](int i) const { return blobs_[i]; }

  /// Calls fn(index) for every blob whose centre is in the square of half-side `radius`.
  template <typename Fn>
  void ForEachNear(PointF p, float radius, Fn&& fn) const {
    const int x0 = Max(0, FloorInt((p.x - radius) * kInverseCell));
    const int y0 = Max(0, FloorInt((p.y - radius) * kInverseCell));
    const int x1 = Min(columns_ - 1, FloorInt((p.x + radius) * kInverseCell));
    const int y1 = Min(rows_ - 1, FloorInt((p.y + radius) * kInverseCell));
    for (int y = y0; y <= y1; ++y) {
      const int first = y * columns_ + x0;
      const int last = y * columns_ + x1;
      if (last < first) continue;
      for (int i = starts_[first]; i < starts_[last + 1]; ++i) {
        const PointF c = blobs_[i].center;
        if (Abs(c.x - p.x) <= radius && Abs(c.y - p.y) <= radius) fn(i);
      }
    }
  }

 private:
  static constexpr float kInverseCell = 1.0f / 16;
  Blob* blobs_;
  int* starts_;
  int count_;
  int columns_;
  int rows_;
};

Level MakeLevel(Arena& arena, const uint8_t* pixels, int width, int height, int stride, float scale);

/// The level at half size (each pixel the mean of 2x2).
Level Halve(Arena& arena, const Level& level);

/// Finds the blobs of the image in one pass over its rows. `light` may be null.
void FindBlobs(Arena& arena, const Level& level, Vec<Blob>& dark, Vec<Blob>* light);

/// Finds the darkest (and lightest) point of every small spot. Unlike blobs, spots that blur
/// has run together are still told apart. Reported as blobs of a fixed size.
void FindSpots(Arena& arena, const Level& level, Vec<Blob>& dark, Vec<Blob>* light);
inline constexpr float kSpotSize = 2.5f;

} // namespace jackalope
