// SPDX-License-Identifier: AGPL-3.0-or-later
//
// Jackalope: a barcode reader for the symbologies zxing-cpp cannot read. This header is all a
// caller needs. See ../README.md.
//
// The code in this folder is freestanding C++20: no standard library, no exceptions and no
// heap use besides one reusable arena. The same files compile into the iOS and Android apps
// and, with plain clang, into the small .wasm the web app uses.

#pragma once

#include <stddef.h>
#include <stdint.h>

namespace jackalope {

enum Format : uint32_t {
  kDotCode = 1 << 0,
  kHanXin = 1 << 1,
  kUspsImb = 1 << 2,
  kRoyalMail = 1 << 3,
  kKix = 1 << 4,
  kAusPost = 1 << 5,
  kJapanPost = 1 << 6,
  kPostal = kUspsImb | kRoyalMail | kKix | kAusPost | kJapanPost,
  kAllFormats = kDotCode | kHanXin | kPostal,
};

struct Options {
  /// Any combination of Format bits.
  uint32_t formats = kAllFormats;
  /// Also look for light symbols on a dark background (DotCode and Han Xin).
  bool tryInvert = true;
  /// Also search the image at reduced sizes, for symbols that are large or noisy.
  bool tryDownscale = true;
  int maxSymbols = 255;
  /// Clockwise turn (0, 90, 180 or 270) that shows the image upright. Results stay in the
  /// image as given; this only settles which way up a symbol that reads two ways is.
  int rotation = 0;
};

struct PointF {
  float x = 0;
  float y = 0;
};

/// Where the character encoding changes: `bytes` from `start` on are in ECI `eci`.
struct EciSpan {
  int eci;
  int start;
  /// False when the symbology implies the encoding and no ECI was present in the symbol.
  bool explicitEci;
};

struct Symbol {
  Format format = kDotCode;
  /// Top-left, top-right, bottom-right, bottom-left of the symbol, in image pixels.
  PointF corners[4];
  const uint8_t* bytes = nullptr;
  int numBytes = 0;
  const EciSpan* spans = nullptr;
  int numSpans = 0;
  bool isGS1 = false;
  bool isInverted = false;
  bool isMirrored = false;
  bool isReaderInit = false;
  /// Digit after the AIM symbology identifier's code letter, without the ECI modifier.
  char identifier[4] = {0, 0, 0, 0};
  int rows = 0;
  int columns = 0;
  /// Han Xin only: version 1-84, error-correction level 1-4. 0 otherwise.
  int version = 0;
  int ecLevel = 0;
  /// Data mask, or -1.
  int mask = -1;
  /// Codewords (or bars) that error correction had to repair.
  int corrected = 0;
  /// Structured append; size 0 when the symbol is not part of a sequence.
  int sequenceIndex = 0;
  int sequenceSize = 0;
  /// Australia Post: true when the customer information was read as digits (N table). The
  /// symbol does not say which table was used, so this is inferred.
  bool numericCustomerInfo = false;
};

class Arena;

/// Scratch memory, reused between frames. Not safe for use by two threads at once.
class Workspace {
 public:
  Workspace();
  ~Workspace();
  Workspace(const Workspace&) = delete;
  Workspace& operator=(const Workspace&) = delete;

  Arena& arena() { return *arena_; }

 private:
  Arena* arena_;
};

/// Finds every symbol in an 8-bit luminance image. The result, and the bytes it points to,
/// stay valid until the next call with the same workspace.
struct Symbols {
  const Symbol* items = nullptr;
  int count = 0;
};
Symbols Read(const uint8_t* luminance, int width, int height, int rowStride, const Options& options,
             Workspace& workspace);

/// Decodes a Han Xin data bit stream (one byte per bit). Exposed for tests: no encoder we
/// have writes every mode.
bool DecodeHanXinBits(const uint8_t* bits, int numBits, Workspace& workspace, Symbol& out);

} // namespace jackalope
