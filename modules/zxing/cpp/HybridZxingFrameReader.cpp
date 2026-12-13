// SPDX-License-Identifier: AGPL-3.0-or-later

#include "HybridZxingFrameReader.hpp"

#include "EverycodeZxing.hpp"

#include <stdexcept>
#include <string>

namespace margelo::nitro::everycodezxing {

namespace {

std::vector<double> ToNumbers(const std::vector<uint8_t>& bytes) {
  return std::vector<double>(bytes.begin(), bytes.end());
}

} // namespace

std::string HybridZxingFrameReader::getZxingVersion() {
  return everycode::zxing::ZXingVersion();
}

std::vector<NativeBarcode> HybridZxingFrameReader::readLuminance(const std::shared_ptr<ArrayBuffer>& plane,
                                                                 double width, double height,
                                                                 double bytesPerRow, double rotation,
                                                                 const NativeReaderOptions& options) {
  const int w = static_cast<int>(width);
  const int h = static_cast<int>(height);
  const int stride = static_cast<int>(bytesPerRow);
  if (plane == nullptr || plane->data() == nullptr) {
    throw std::invalid_argument("ZxingFrameReader: the luma plane has no data");
  }
  if (w <= 0 || h <= 0 || stride < w) {
    throw std::invalid_argument("ZxingFrameReader: invalid plane size " + std::to_string(w) + "x" +
                                std::to_string(h) + " (row " + std::to_string(stride) + ")");
  }
  // The last row may be shorter than bytesPerRow, so only require what zxing will touch.
  const size_t needed = static_cast<size_t>(stride) * static_cast<size_t>(h - 1) + static_cast<size_t>(w);
  if (plane->size() < needed) {
    throw std::invalid_argument("ZxingFrameReader: the luma plane is smaller than " + std::to_string(w) + "x" +
                                std::to_string(h));
  }

  everycode::zxing::Options opts;
  opts.formats = options.formats;
  opts.tryHarder = options.tryHarder;
  opts.tryRotate = options.tryRotate;
  opts.tryInvert = options.tryInvert;
  opts.tryDownscale = options.tryDownscale;
  opts.maxSymbols = static_cast<int>(options.maxSymbols);

  auto results = everycode::zxing::ReadLuminance(plane->data(), w, h, stride, static_cast<int>(rotation), opts);

  std::vector<NativeBarcode> out;
  out.reserve(results.size());
  for (const auto& r : results) {
    std::vector<double> position(std::begin(r.position), std::end(r.position));
    out.emplace_back(r.format, r.symbology, ToNumbers(r.bytes), ToNumbers(r.bytesECI), r.text, r.contentType,
                     r.hasECI, r.ecLevel, r.version, r.symbologyIdentifier, static_cast<double>(r.sequenceSize),
                     static_cast<double>(r.sequenceIndex), r.sequenceId, r.isMirrored, r.isInverted,
                     std::move(position), static_cast<double>(r.orientation), r.extraJson,
                     static_cast<double>(r.lineCount));
  }
  return out;
}

} // namespace margelo::nitro::everycodezxing
