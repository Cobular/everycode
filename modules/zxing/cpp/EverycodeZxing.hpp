// SPDX-License-Identifier: AGPL-3.0-or-later
//
// Thin shim over the zxing-cpp core API, shared by the iOS (Objective-C++) and Android
// (JNI) sides of the module. zxing-cpp's official iOS and Android wrappers drop several
// Barcode fields (bytesECI, hasECI, version, isMirrored, isInverted, the symbology name),
// so both platforms call the core through this file instead.

#pragma once

#include <cstdint>
#include <string>
#include <vector>

namespace everycode::zxing {

struct Options {
  /// Format names, e.g. {"QRCode", "EAN13"}: zxing's and Jackalope's
  /// (JackalopeBridge.cpp). Empty means all readable formats.
  std::vector<std::string> formats;
  bool tryHarder = true;
  bool tryRotate = true;
  bool tryInvert = true;
  bool tryDownscale = true;
  /// 0 keeps zxing's default (255).
  int maxSymbols = 0;
};

struct Result {
  std::string format;
  std::string symbology;
  std::vector<uint8_t> bytes;
  std::vector<uint8_t> bytesECI;
  std::string text;
  std::string contentType;
  bool hasECI = false;
  std::string ecLevel;
  std::string version;
  std::string symbologyIdentifier;
  /// -1 when the symbol is not part of a structured append sequence.
  int sequenceSize = -1;
  int sequenceIndex = -1;
  std::string sequenceId;
  bool isMirrored = false;
  bool isInverted = false;
  /// x/y pairs: top-left, top-right, bottom-right, bottom-left.
  int position[8] = {0, 0, 0, 0, 0, 0, 0, 0};
  int orientation = 0;
  /// zxing's `extra()` JSON object ("{}" when empty).
  std::string extraJson;
  /// Scan lines that agreed on a linear read; 0 for matrix codes.
  int lineCount = 0;
};

/// Decodes an 8-bit luminance image. `rotation` (0/90/180/270, clockwise) turns the image
/// upright first, so positions come back in upright image coordinates.
/// Throws std::invalid_argument for an unknown format name.
std::vector<Result> ReadLuminance(const uint8_t* data, int width, int height, int rowStride,
                                  int rotation, const Options& options);

/// The zxing-cpp version this shim was compiled against, e.g. "3.2.0".
const char* ZXingVersion();

} // namespace everycode::zxing
