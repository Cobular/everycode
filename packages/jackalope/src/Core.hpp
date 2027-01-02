// SPDX-License-Identifier: AGPL-3.0-or-later
//
// Small building blocks for the readers: arena memory, a growable array and float helpers.

#pragma once

#include "Jackalope.hpp"

namespace jackalope {

/// Bump allocator over a few large chunks that are kept for the next frame.
class Arena {
 public:
  void* Allocate(size_t size);
  template <typename T>
  T* Array(int count) {
    return static_cast<T*>(Allocate(sizeof(T) * static_cast<size_t>(count > 0 ? count : 1)));
  }
  void Reset() {
    current_ = 0;
    used_ = 0;
  }
  void Release();

  /// Everything allocated after `Here` is given back by `Rewind`.
  struct Mark {
    int chunk;
    size_t used;
  };
  Mark Here() const { return {current_, used_}; }
  void Rewind(Mark mark) {
    current_ = mark.chunk;
    used_ = mark.used;
  }

 private:
  static constexpr int kMaxChunks = 32;
  struct Chunk {
    uint8_t* data;
    size_t size;
  };
  Chunk chunks_[kMaxChunks] = {};
  int numChunks_ = 0;
  int current_ = 0;
  size_t used_ = 0;
};

/// Growable array of trivially copyable items in an arena.
template <typename T>
class Vec {
 public:
  explicit Vec(Arena& arena, int capacity = 64)
      : arena_(&arena), data_(arena.Array<T>(capacity)), size_(0), capacity_(capacity) {}

  int size() const { return size_; }
  bool empty() const { return size_ == 0; }
  T* data() { return data_; }
  const T* data() const { return data_; }
  T& operator[](int i) { return data_[i]; }
  const T& operator[](int i) const { return data_[i]; }
  T* begin() { return data_; }
  T* end() { return data_ + size_; }
  const T* begin() const { return data_; }
  const T* end() const { return data_ + size_; }
  void clear() { size_ = 0; }
  void pop() { --size_; }
  void push(const T& item) {
    if (size_ == capacity_) Grow();
    data_[size_++] = item;
  }

 private:
  void Grow() {
    T* bigger = arena_->Array<T>(capacity_ * 2);
    __builtin_memcpy(static_cast<void*>(bigger), data_, sizeof(T) * static_cast<size_t>(size_));
    data_ = bigger;
    capacity_ *= 2;
  }

  Arena* arena_;
  T* data_;
  int size_;
  int capacity_;
};

inline float Sqrt(float v) { return __builtin_sqrtf(v); }
inline float Abs(float v) { return __builtin_fabsf(v); }
inline double Abs(double v) { return __builtin_fabs(v); }
inline int Abs(int v) { return v < 0 ? -v : v; }
template <typename T>
constexpr T Min(T a, T b) {
  return b < a ? b : a;
}
template <typename T>
constexpr T Max(T a, T b) {
  return a < b ? b : a;
}
template <typename T>
constexpr T Clamp(T v, T lo, T hi) {
  return v < lo ? lo : v > hi ? hi : v;
}
template <typename T>
void Swap(T& a, T& b) {
  T t = a;
  a = b;
  b = t;
}
inline int FloorInt(float v) {
  const int i = static_cast<int>(v);
  return v < static_cast<float>(i) ? i - 1 : i;
}
inline int RoundInt(float v) { return FloorInt(v + 0.5f); }

inline PointF operator+(PointF a, PointF b) { return {a.x + b.x, a.y + b.y}; }
inline PointF operator-(PointF a, PointF b) { return {a.x - b.x, a.y - b.y}; }
inline PointF operator*(PointF a, float s) { return {a.x * s, a.y * s}; }
inline float Dot(PointF a, PointF b) { return a.x * b.x + a.y * b.y; }
inline float Cross(PointF a, PointF b) { return a.x * b.y - a.y * b.x; }
inline float Length(PointF a) { return Sqrt(Dot(a, a)); }

} // namespace jackalope
