// SPDX-License-Identifier: AGPL-3.0-or-later
//
// VisionCamera frame-processor plugin: a Nitro HybridObject (pure C++ on both platforms)
// that runs zxing-cpp on a frame's luma plane. Autolinked through nitrogen as
// "ZxingFrameReader" (see nitro.json).

#pragma once

#include "HybridZxingFrameReaderSpec.hpp"

namespace margelo::nitro::everycodezxing {

class HybridZxingFrameReader : public HybridZxingFrameReaderSpec {
public:
  HybridZxingFrameReader() : HybridObject(TAG) {}

  std::string getZxingVersion() override;

  std::vector<NativeBarcode> readLuminance(const std::shared_ptr<ArrayBuffer>& plane, double width,
                                           double height, double bytesPerRow, double rotation,
                                           const NativeReaderOptions& options) override;
};

} // namespace margelo::nitro::everycodezxing
