// SPDX-License-Identifier: AGPL-3.0-or-later
//
// Runs Jackalope (packages/jackalope) next to zxing-cpp and reports what it finds in the same
// form, so callers see one reader. src/web/jackalope.ts does the same on web.

#pragma once

#include "EverycodeZxing.hpp"

#include <cstdint>
#include <string>
#include <vector>

namespace everycode::zxing {

/// Jackalope's bit for a format name ("DotCode", "HanXin", "USPSIMb"...), or 0 for a name
/// that is zxing's to know.
uint32_t JackalopeFormat(const std::string& name);

/// Every format Jackalope knows.
uint32_t AllJackalopeFormats();

/// Like ReadLuminance, for the formats in the bit set `formats`.
std::vector<Result> ReadJackalope(const uint8_t* data, int width, int height, int rowStride, int rotation,
                                     uint32_t formats, const Options& options);

} // namespace everycode::zxing
