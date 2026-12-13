// SPDX-License-Identifier: AGPL-3.0-or-later

#include "EverycodeZxing.hpp"

#include "Barcode.h"
#include "BarcodeFormat.h"
#include "ContentType.h"
#include "ImageView.h"
#include "ReadBarcode.h"
#include "ReaderOptions.h"
#include "Version.h"

#include <stdexcept>
#include <utility>

namespace everycode::zxing {

using namespace ::ZXing;

namespace {

ReaderOptions ToReaderOptions(const Options& options) {
  ReaderOptions opts;
  if (!options.formats.empty()) {
    std::vector<BarcodeFormat> formats;
    for (const auto& name : options.formats) {
      // Throws std::invalid_argument for unknown names, which callers surface as an error.
      formats.push_back(BarcodeFormatFromString(name));
    }
    opts.setFormats(BarcodeFormats(std::move(formats)));
  } else {
    opts.setFormats(BarcodeFormat::AllReadable);
  }
  opts.setTryHarder(options.tryHarder);
  opts.setTryRotate(options.tryRotate);
  opts.setTryInvert(options.tryInvert);
  opts.setTryDownscale(options.tryDownscale);
  // Read EAN-2/EAN-5 add-ons (book prices, magazine issues). zxing then reports a symbol both
  // with and without its add-on; the JS side keeps the one with it (src/core/settle-reads.ts).
  opts.setEanAddOnSymbol(EanAddOnSymbol::Read);
  if (options.maxSymbols > 0) {
    opts.setMaxNumberOfSymbols(static_cast<uint8_t>(options.maxSymbols > 255 ? 255 : options.maxSymbols));
  }
  return opts;
}

Result ToResult(const Barcode& barcode) {
  Result r;
  r.format = std::string(EnumName(barcode.format()));
  r.symbology = std::string(EnumName(barcode.symbology()));
  r.bytes = barcode.bytes();
  r.bytesECI = barcode.bytesECI();
  r.text = barcode.text();
  r.contentType = ToString(barcode.contentType());
  r.hasECI = barcode.hasECI();
  r.ecLevel = barcode.extra(BarcodeExtra::ECLevel);
  r.version = barcode.extra(BarcodeExtra::Version);
  r.symbologyIdentifier = barcode.symbologyIdentifier();
  r.sequenceSize = barcode.sequenceSize();
  r.sequenceIndex = barcode.sequenceIndex();
  r.sequenceId = barcode.sequenceId();
  r.isMirrored = barcode.isMirrored();
  r.isInverted = barcode.isInverted();
  const auto& pos = barcode.position();
  for (int i = 0; i < 4; ++i) {
    r.position[i * 2] = pos[i].x;
    r.position[i * 2 + 1] = pos[i].y;
  }
  r.orientation = barcode.rotation();
  r.extraJson = barcode.extra();
  if (r.extraJson.empty()) {
    r.extraJson = "{}";
  }
  r.lineCount = barcode.lineCount();
  return r;
}

} // namespace

std::vector<Result> ReadLuminance(const uint8_t* data, int width, int height, int rowStride,
                                  int rotation, const Options& options) {
  ImageView image(data, width, height, ImageFormat::Lum, rowStride);
  if (rotation % 360 != 0) {
    image = image.rotated(rotation);
  }
  auto barcodes = ReadBarcodes(image, ToReaderOptions(options));
  std::vector<Result> results;
  results.reserve(barcodes.size());
  for (const auto& barcode : barcodes) {
    if (barcode.isValid()) {
      results.push_back(ToResult(barcode));
    }
  }
  return results;
}

const char* ZXingVersion() {
  return ZXING_VERSION_STR;
}

} // namespace everycode::zxing
