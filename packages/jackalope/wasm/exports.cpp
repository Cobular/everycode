// SPDX-License-Identifier: AGPL-3.0-or-later
//
// Jackalope for JavaScript: a handful of plain functions over the module's linear memory.
// modules/zxing/src/web/jackalope.ts is the other side of it. Build it with
// `bun run build:jackalope`.

#include "Core.hpp"
#include "Jackalope.hpp"

inline void* operator new(size_t, void* p) noexcept { return p; }

using namespace jackalope;

namespace {

/// One symbol as modules/zxing/src/web/jackalope.ts reads it: 4-byte little-endian fields, in this order.
struct Record {
  uint32_t format;
  /// x/y pairs: top-left, top-right, bottom-right, bottom-left.
  float corners[8];
  const uint8_t* bytes;
  int32_t numBytes;
  /// Three numbers per entry: ECI, start, explicit or not.
  const int32_t* spans;
  int32_t numSpans;
  /// Bit 0 GS1, 1 inverted, 2 mirrored, 3 reader initialisation.
  uint32_t flags;
  /// The AIM identifier's letter and digit, as character codes.
  uint32_t letter;
  uint32_t modifier;
  int32_t rows;
  int32_t columns;
  int32_t version;
  int32_t ecLevel;
  int32_t mask;
  int32_t sequenceIndex;
  int32_t sequenceSize;
};
static_assert(sizeof(Record) == 23 * 4);

constexpr int kMaxSymbols = 64;
constexpr int kMaxSpans = 256;

Record g_records[kMaxSymbols];
int32_t g_spans[kMaxSpans * 3];
alignas(Workspace) uint8_t g_workspace[sizeof(Workspace)];
bool g_hasWorkspace = false;
constinit Arena g_pixels;
uint8_t* g_image = nullptr;
int g_imageSize = 0;
int g_numSpans = 0;

Workspace& SharedWorkspace() {
  if (!g_hasWorkspace) new (g_workspace) Workspace();
  g_hasWorkspace = true;
  return *reinterpret_cast<Workspace*>(g_workspace);
}

/// False when there is no room left for the symbol's encodings.
bool Fill(Record& r, const Symbol& s) {
  if (g_numSpans + s.numSpans > kMaxSpans) return false;
  r.format = s.format;
  for (int i = 0; i < 4; ++i) {
    r.corners[2 * i] = s.corners[i].x;
    r.corners[2 * i + 1] = s.corners[i].y;
  }
  r.bytes = s.bytes;
  r.numBytes = s.numBytes;
  r.spans = g_spans + 3 * g_numSpans;
  r.numSpans = s.numSpans;
  for (int i = 0; i < s.numSpans; ++i, ++g_numSpans) {
    g_spans[3 * g_numSpans] = s.spans[i].eci;
    g_spans[3 * g_numSpans + 1] = s.spans[i].start;
    g_spans[3 * g_numSpans + 2] = s.spans[i].explicitEci ? 1 : 0;
  }
  r.flags = (s.isGS1 ? 1u : 0u) | (s.isInverted ? 2u : 0u) | (s.isMirrored ? 4u : 0u) | (s.isReaderInit ? 8u : 0u);
  r.letter = static_cast<uint8_t>(s.identifier[1]);
  r.modifier = static_cast<uint8_t>(s.identifier[2]);
  r.rows = s.rows;
  r.columns = s.columns;
  r.version = s.version;
  r.ecLevel = s.ecLevel;
  r.mask = s.mask;
  r.sequenceIndex = s.sequenceIndex;
  r.sequenceSize = s.sequenceSize;
  return true;
}

} // namespace

extern "C" {

/// Bytes per record, so the caller can tell a .wasm that does not match its code.
[[clang::export_name("recordSize")]] int RecordSize() { return sizeof(Record); }

[[clang::export_name("records")]] const Record* Records() { return g_records; }

/// Room for an RGBA image of `size` bytes. Calling this may grow the memory, which detaches
/// views of it. Asking for a larger image than last time leaves the old one's room unused.
[[clang::export_name("pixels")]] uint8_t* Pixels(int size) {
  if (size > g_imageSize) {
    g_image = g_pixels.Array<uint8_t>(size);
    g_imageSize = size;
  }
  return g_image;
}

/// Reads the RGBA image in `pixels`, which it overwrites with its luminance. Returns how many records
/// were filled; what they point to stays valid until the next call. `flags`: bit 0 also
/// looks for light-on-dark symbols, bit 1 also searches reduced sizes.
[[clang::export_name("read")]] int ReadRgba(int width, int height, uint32_t formats, uint32_t flags,
                                            int maxSymbols) {
  uint8_t* pixels = g_image;
  if (pixels == nullptr || width <= 0 || height <= 0 || width > g_imageSize / 4 / height) return -1;
  // The same weights as zxing's.
  const int n = width * height;
  for (int i = 0; i < n; ++i) {
    const uint8_t* p = pixels + 4 * i;
    pixels[i] = static_cast<uint8_t>((306 * p[0] + 601 * p[1] + 117 * p[2] + 0x200) >> 10);
  }

  Options options;
  options.formats = formats;
  options.tryInvert = (flags & 1) != 0;
  options.tryDownscale = (flags & 2) != 0;
  options.maxSymbols = maxSymbols > 0 && maxSymbols < kMaxSymbols ? maxSymbols : kMaxSymbols;
  const Symbols symbols = Read(pixels, width, height, width, options, SharedWorkspace());

  g_numSpans = 0;
  int count = 0;
  while (count < symbols.count && count < kMaxSymbols && Fill(g_records[count], symbols.items[count])) ++count;
  return count;
}

/// For tests: decodes the Han Xin data bits in `pixels`, one per byte, into the first record.
/// No encoder at hand draws every mode.
[[clang::export_name("readHanXinBits")]] int ReadHanXinBits(int numBits) {
  Workspace& workspace = SharedWorkspace();
  workspace.arena().Reset();
  Symbol symbol;
  g_numSpans = 0;
  return DecodeHanXinBits(g_image, numBits, workspace, symbol) && Fill(g_records[0], symbol) ? 1 : 0;
}

} // extern "C"
