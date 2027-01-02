// SPDX-License-Identifier: AGPL-3.0-or-later

#include "JackalopeBridge.hpp"

#include "Jackalope.hpp"

#include "CharacterSet.h"
#include "Content.h"
#include "ECI.h"
#include "SymbologyIdentifier.h"

#include <cmath>
#include <mutex>
#include <string_view>

namespace everycode::zxing {

namespace {

struct FormatName {
  jackalope::Format format;
  const char* name;
};
// The same names as JACKALOPE_FORMATS in src/web/jackalope.ts.
constexpr FormatName kNames[] = {
    {jackalope::kDotCode, "DotCode"},   {jackalope::kHanXin, "HanXin"}, {jackalope::kUspsImb, "USPSIMb"},
    {jackalope::kRoyalMail, "RM4SCC"},  {jackalope::kKix, "KIX"},       {jackalope::kAusPost, "AusPost"},
    {jackalope::kJapanPost, "JapanPost"},
};

const char* NameOf(jackalope::Format format) {
  for (const auto& entry : kNames) {
    if (entry.format == format) return entry.name;
  }
  return "";
}

/// Lets zxing's own rules turn the bytes into text, a content type and ECI bytes.
::ZXing::Content ToContent(const jackalope::Symbol& symbol) {
  using namespace ::ZXing;
  Content content;
  content.symbology.code = symbol.identifier[1];
  content.symbology.modifier = symbol.identifier[2];
  // AIM's "with ECI" variants: ]J3 and ]J4 for DotCode, ]h1 for Han Xin.
  content.symbology.eciModifierOffset = symbol.format == jackalope::kDotCode                   ? 3
                                        : symbol.format == jackalope::kHanXin && !symbol.isGS1 ? 1
                                                                                            : 0;
  content.symbology.aiFlag = symbol.isGS1 ? AIFlag::GS1 : AIFlag::None;
  int at = 0;
  for (int i = 0; i < symbol.numSpans; ++i) {
    const auto& span = symbol.spans[i];
    content.append(ByteView(symbol.bytes + at, span.start - at));
    at = span.start;
    if (span.explicitEci) {
      content.switchEncoding(ECI(span.eci));
    } else {
      content.switchEncoding(ToCharacterSet(ECI(span.eci)));
    }
  }
  content.append(ByteView(symbol.bytes + at, symbol.numBytes - at));
  return content;
}

Result ToResult(const jackalope::Symbol& symbol, int width, int height, int rotation) {
  Result r;
  r.format = r.symbology = NameOf(symbol.format);
  r.bytes.assign(symbol.bytes, symbol.bytes + symbol.numBytes);
  const auto content = ToContent(symbol);
  const auto withEci = content.bytesECI();
  r.bytesECI.assign(withEci.begin(), withEci.end());
  r.text = content.text(::ZXing::TextMode::HRI);
  r.contentType = ToString(content.type());
  r.hasECI = content.hasECI;
  r.symbologyIdentifier = content.symbology.toString();

  // DotCode has sizes, not versions, like Data Matrix; Han Xin has both versions and levels.
  std::string extra;
  auto add = [&](const char* key, const std::string& json) {
    extra += (extra.empty() ? "" : ",") + ('"' + std::string(key) + "\":" + json);
  };
  if (symbol.mask >= 0) add("DataMask", std::to_string(symbol.mask));
  if (symbol.format == jackalope::kDotCode) {
    r.version = std::to_string(symbol.rows) + "x" + std::to_string(symbol.columns);
  } else if (symbol.version > 0) {
    r.version = std::to_string(symbol.version);
  }
  if (!r.version.empty()) add("Version", '"' + r.version + '"');
  if (symbol.ecLevel > 0) {
    r.ecLevel = "L" + std::to_string(symbol.ecLevel);
    add("ECLevel", '"' + r.ecLevel + '"');
  }
  if (symbol.isReaderInit) add("ReaderInit", "true");
  r.extraJson = "{" + extra + "}";

  if (symbol.sequenceSize > 0) {
    r.sequenceSize = symbol.sequenceSize;
    r.sequenceIndex = symbol.sequenceIndex;
  }
  r.isMirrored = symbol.isMirrored;
  r.isInverted = symbol.isInverted;

  // Jackalope takes the image as it lies; turn what it found upright instead.
  jackalope::PointF p[4];
  for (int i = 0; i < 4; ++i) {
    const auto [x, y] = symbol.corners[i];
    switch (rotation) {
      case 90: p[i] = {static_cast<float>(height) - y, x}; break;
      case 180: p[i] = {static_cast<float>(width) - x, static_cast<float>(height) - y}; break;
      case 270: p[i] = {y, static_cast<float>(width) - x}; break;
      default: p[i] = {x, y}; break;
    }
    r.position[i * 2] = static_cast<int>(std::lround(p[i].x));
    r.position[i * 2 + 1] = static_cast<int>(std::lround(p[i].y));
  }
  const float dx = p[1].x + p[2].x - p[0].x - p[3].x;
  const float dy = p[1].y + p[2].y - p[0].y - p[3].y;
  r.orientation = static_cast<int>(std::lround(std::atan2(dy, dx) * 180 / 3.14159265358979));
  return r;
}

} // namespace

uint32_t JackalopeFormat(const std::string& name) {
  for (const auto& entry : kNames) {
    if (name == entry.name) return entry.format;
  }
  return 0;
}

uint32_t AllJackalopeFormats() {
  return jackalope::kAllFormats;
}

std::vector<Result> ReadJackalope(const uint8_t* data, int width, int height, int rowStride, int rotation,
                                     uint32_t formats, const Options& options) {
  jackalope::Options opts;
  opts.formats = formats;
  opts.tryInvert = options.tryInvert;
  opts.tryDownscale = options.tryDownscale;
  if (options.maxSymbols > 0) opts.maxSymbols = options.maxSymbols;

  const int turn = ((rotation % 360) + 360) % 360;
  opts.rotation = turn;
  auto read = [&](jackalope::Workspace& workspace) {
    const auto symbols = jackalope::Read(data, width, height, rowStride, opts, workspace);
    std::vector<Result> results;
    results.reserve(symbols.count);
    for (int i = 0; i < symbols.count; ++i) results.push_back(ToResult(symbols.items[i], width, height, turn));
    return results;
  };

  // Camera frames come one at a time and share one workspace. A large still, or a second
  // caller at the same moment, gets its own and gives it back.
  constexpr int kLargeImage = 1 << 21;
  static std::mutex mutex;
  static jackalope::Workspace shared;
  if (width <= kLargeImage / (height > 0 ? height : 1)) {
    std::unique_lock<std::mutex> lock(mutex, std::try_to_lock);
    if (lock.owns_lock()) return read(shared);
  }
  jackalope::Workspace own;
  return read(own);
}

} // namespace everycode::zxing
