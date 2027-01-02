// SPDX-License-Identifier: AGPL-3.0-or-later

#include "Core.hpp"

#ifdef __wasm__

extern "C" {
extern uint8_t __heap_base;

// clang lowers struct copies and fills to these; there is no C library to provide them.
void* memcpy(void* dst, const void* src, size_t n) {
  uint8_t* d = static_cast<uint8_t*>(dst);
  const uint8_t* s = static_cast<const uint8_t*>(src);
  while (n-- > 0) *d++ = *s++;
  return dst;
}
void* memset(void* dst, int value, size_t n) {
  uint8_t* d = static_cast<uint8_t*>(dst);
  while (n-- > 0) *d++ = static_cast<uint8_t>(value);
  return dst;
}
}

namespace {
constexpr size_t kPage = 65536;
size_t g_top = 0;

// Memory only grows; the arena keeps and reuses what it gets.
void* SystemAllocate(size_t size) {
  if (g_top == 0) g_top = (reinterpret_cast<size_t>(&__heap_base) + 15) & ~size_t{15};
  const size_t start = g_top;
  const size_t end = start + ((size + 15) & ~size_t{15});
  const size_t have = __builtin_wasm_memory_size(0) * kPage;
  if (end > have && __builtin_wasm_memory_grow(0, (end - have + kPage - 1) / kPage) == SIZE_MAX) {
    __builtin_trap();
  }
  g_top = end;
  return reinterpret_cast<void*>(start);
}
void SystemFree(void*) {}
} // namespace

#else

#include <stdlib.h>

namespace {
void* SystemAllocate(size_t size) {
  void* p = malloc(size);
  if (p == nullptr) abort();
  return p;
}
void SystemFree(void* p) { free(p); }
} // namespace

#endif

namespace jackalope {

void* Arena::Allocate(size_t size) {
  constexpr size_t kMinChunk = size_t{1} << 20;
  size = (size + 15) & ~size_t{15};
  while (current_ < numChunks_) {
    if (used_ + size <= chunks_[current_].size) {
      void* p = chunks_[current_].data + used_;
      used_ += size;
      return p;
    }
    ++current_;
    used_ = 0;
  }
  if (numChunks_ == kMaxChunks) __builtin_trap();
  // Later chunks double, so a handful is enough for any image.
  const size_t grown = numChunks_ > 0 ? chunks_[numChunks_ - 1].size * 2 : kMinChunk;
  const size_t chunk = Max(size, grown);
  chunks_[numChunks_] = {static_cast<uint8_t*>(SystemAllocate(chunk)), chunk};
  current_ = numChunks_++;
  used_ = size;
  return chunks_[current_].data;
}

void Arena::Release() {
  for (int i = 0; i < numChunks_; ++i) SystemFree(chunks_[i].data);
  numChunks_ = 0;
  Reset();
}

Workspace::Workspace() : arena_(static_cast<Arena*>(SystemAllocate(sizeof(Arena)))) {
  *arena_ = Arena{};
}

Workspace::~Workspace() {
  arena_->Release();
  SystemFree(arena_);
}

} // namespace jackalope
