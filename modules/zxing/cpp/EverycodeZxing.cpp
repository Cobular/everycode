// SPDX-License-Identifier: AGPL-3.0-or-later

#include "EverycodeZxing.hpp"

#include "JackalopeBridge.hpp"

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

/// `names`: the zxing formats to look for; empty means all of them.
ReaderOptions ToReaderOptions(const Options& options, const std::vector<std::string>& names) {
  ReaderOptions opts;
  if (!names.empty()) {
    std::vector<BarcodeFormat> formats;
    for (const auto& name : names) {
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

// Mirrors needsAddOnPass in src/core/settle-reads.ts: an ISBN, ISMN or ISSN (978/979/977) read
// without its add-on.
bool NeedsAddOnPass(const Barcodes& barcodes) {
  for (const auto& barcode : barcodes) {
    const auto text = barcode.text();
    if (barcode.isValid() && EnumName(barcode.format()) == std::string_view("EAN13") &&
        text.size() == 13 && text.compare(0, 2, "97") == 0 && text[2] >= '7' && text[2] <= '9' &&
        barcode.extra(BarcodeExtra::EanAddOn).empty()) {
      return true;
    }
  }
  return false;
}

std::vector<Result> ReadZXing(const uint8_t* data, int width, int height, int rowStride, int rotation,
                              const Options& options, const std::vector<std::string>& names) {
  ImageView image(data, width, height, ImageFormat::Lum, rowStride);
  if (rotation % 360 != 0) {
    image = image.rotated(rotation);
  }
  auto readerOptions = ToReaderOptions(options, names);
  auto barcodes = ReadBarcodes(image, readerOptions);
  if (NeedsAddOnPass(barcodes)) {
    // A book's or periodical's add-on is often printed small or blurred: zxing drops the few
    // scan lines that read it in favour of the many that read the code alone. Requiring it
    // finds it; settleReads (src/core/settle-reads.ts) then keeps that read over the bare one.
    ReaderOptions addOnOptions = readerOptions;
    addOnOptions.setFormats(BarcodeFormatFromString("EAN13"));
    addOnOptions.setEanAddOnSymbol(EanAddOnSymbol::Require);
    for (auto& barcode : ReadBarcodes(image, addOnOptions)) {
      barcodes.push_back(std::move(barcode));
    }
  }
  std::vector<Result> results;
  results.reserve(barcodes.size());
  for (const auto& barcode : barcodes) {
    if (barcode.isValid()) {
      results.push_back(ToResult(barcode));
    }
  }
  return results;
}

} // namespace

std::vector<Result> ReadLuminance(const uint8_t* data, int width, int height, int rowStride,
                                  int rotation, const Options& options) {
  // Jackalope takes the formats zxing does not know.
  uint32_t own = options.formats.empty() ? AllJackalopeFormats() : 0;
  std::vector<std::string> names;
  for (const auto& name : options.formats) {
    if (const uint32_t format = JackalopeFormat(name)) {
      own |= format;
    } else {
      names.push_back(name);
    }
  }
  std::vector<Result> results;
  if (options.formats.empty() || !names.empty()) {
    results = ReadZXing(data, width, height, rowStride, rotation, options, names);
  }
  const int found = static_cast<int>(results.size());
  if (own != 0 && (options.maxSymbols <= 0 || found < options.maxSymbols)) {
    Options rest = options;
    if (options.maxSymbols > 0) rest.maxSymbols = options.maxSymbols - found;
    for (auto& result : ReadJackalope(data, width, height, rowStride, rotation, own, rest)) {
      results.push_back(std::move(result));
    }
  }
  return results;
}

const char* ZXingVersion() {
  return ZXING_VERSION_STR;
}

} // namespace everycode::zxing
