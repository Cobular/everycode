// SPDX-License-Identifier: AGPL-3.0-or-later
//
// The measuring half of the test bench. bench.ts draws the codes, runs this and reports.
//
//   bench reads <corpus> <tries>   how often each code reads under each condition
//   bench false <tries> <image>... codes reported in images that hold none of ours
//   bench speed <image>...         time per image
//
// An image argument is "<width>x<height>:<file>", the file being raw 8-bit luminance. Results
// are tab-separated lines on stdout.

#include "Jackalope.hpp"

#include <algorithm>
#include <atomic>
#include <chrono>
#include <cmath>
#include <cstdio>
#include <cstdlib>
#include <fstream>
#include <mutex>
#include <sstream>
#include <string>
#include <thread>
#include <vector>

using namespace jackalope;

namespace {

/// Frame size of the camera on every platform.
constexpr int kWidth = 1280;
constexpr int kHeight = 720;

struct Image {
  int width = 0;
  int height = 0;
  std::vector<uint8_t> pixels;
};

/// The same numbers on every machine, which the standard distributions don't promise.
class Random {
 public:
  explicit Random(const std::string& seed) {
    for (const char c : seed) state_ = (state_ ^ static_cast<uint8_t>(c)) * 0x100000001b3;
  }
  uint64_t Next() {
    uint64_t z = state_ += 0x9e3779b97f4a7c15;
    z = (z ^ (z >> 30)) * 0xbf58476d1ce4e5b9;
    z = (z ^ (z >> 27)) * 0x94d049bb133111eb;
    return z ^ (z >> 31);
  }
  float Uniform(float low, float high) { return low + (high - low) * static_cast<float>(Next() >> 40) / 0x1p24f; }
  float Gaussian() {
    return std::sqrt(-2 * std::log(Uniform(0x1p-24f, 1))) * std::cos(Uniform(0, 2 * static_cast<float>(M_PI)));
  }

 private:
  uint64_t state_ = 0xcbf29ce484222325;
};

bool ReadFile(const std::string& path, Image& image) {
  std::ifstream in(path, std::ios::binary);
  image.pixels.assign(std::istreambuf_iterator<char>(in), {});
  return image.width > 0 && image.height > 0 &&
         image.pixels.size() == static_cast<size_t>(image.width) * static_cast<size_t>(image.height);
}

Image LoadImage(const std::string& argument) {
  Image image;
  int start = 0;
  if (std::sscanf(argument.c_str(), "%dx%d:%n", &image.width, &image.height, &start) < 2 || start == 0 ||
      !ReadFile(argument.substr(static_cast<size_t>(start)), image)) {
    std::fprintf(stderr, "bad image: %s\n", argument.c_str());
    std::exit(2);
  }
  return image;
}

/// Runs job(0), job(1)... on half the cores, so the machine stays usable. Each thread has a
/// workspace, as in the app.
template <typename Job>
void InParallel(size_t count, Job job) {
  std::atomic<size_t> next{0};
  std::vector<std::thread> threads;
  for (unsigned i = 0; i < std::max(1u, std::thread::hardware_concurrency() / 2); ++i) {
    threads.emplace_back([&] {
      Workspace workspace;
      for (size_t k = next++; k < count; k = next++) job(k, workspace);
    });
  }
  for (auto& thread : threads) thread.join();
}

std::string Hex(const uint8_t* bytes, int count) {
  std::string out;
  for (int i = 0; i < count; ++i) {
    char digits[3];
    std::snprintf(digits, sizeof digits, "%02x", bytes[i]);
    out += digits;
  }
  return out.empty() ? "-" : out;
}

// --- reads ---

/// One code of the corpus, drawn upright and sharp.
struct Code {
  std::string name;
  uint32_t format;
  bool isGS1;
  std::string hex;
  Image image;
};

std::vector<Code> LoadCorpus(const std::string& path) {
  std::vector<Code> codes;
  std::ifstream in(path);
  for (std::string line; std::getline(in, line);) {
    std::istringstream fields(line);
    Code code;
    std::string file;
    fields >> code.name >> code.format >> code.isGS1 >> code.hex >> code.image.width >> code.image.height >> file;
    if (!ReadFile(file, code.image)) {
      std::fprintf(stderr, "bad corpus line: %s\n", line.c_str());
      std::exit(2);
    }
    codes.push_back(std::move(code));
  }
  return codes;
}

/// How a code is photographed. Every try also turns it to a random angle.
struct Condition {
  std::string name;
  /// Frame pixels per drawn pixel. The corpus is drawn at about 6 px per module.
  float scale = 0.4f;
  /// Perspective: 0 is head-on, 0.4 makes the near side more than twice as large as the far.
  float tilt = 0;
  /// Radius (sigma) in frame pixels.
  float blur = 0.6f;
  /// Standard deviation, in grey levels.
  float noise = 2;
  float contrast = 0.85f;
  /// As if wrapped around a bottle: 0.8 covers almost half of it.
  float curve = 0;
  /// Height against width, for a print that is stretched.
  float squash = 1;
  bool inverted = false;
  bool mirrored = false;
  /// Dark and light patches over the code, and their size against its diagonal.
  int patches = 0;
  float patchSize = 0;
  /// Part of the code is off the picture.
  bool cut = false;
};

std::vector<Condition> Conditions() {
  std::vector<Condition> all;
  auto add = [&](const char* name, float value, auto set) {
    Condition c;
    char label[40];
    std::snprintf(label, sizeof label, value != 0 ? "%s %g" : "%s", name, static_cast<double>(value));
    c.name = label;
    set(c);
    all.push_back(c);
  };
  for (const float v : {0.5f, 0.33f, 0.25f, 0.2f, 0.167f}) add("scale", v, [&](Condition& c) { c.scale = v; });
  for (const float v : {1.0f, 1.5f, 2.0f}) {
    add("blur", v, [&](Condition& c) { c.scale = 0.33f, c.blur = v; });
  }
  for (const float v : {6.0f, 12.0f, 20.0f, 30.0f}) {
    add("noise", v, [&](Condition& c) { c.scale = 0.33f, c.noise = v; });
  }
  for (const float v : {0.1f, 0.2f, 0.3f, 0.4f}) add("tilt", v, [&](Condition& c) { c.tilt = v; });
  for (const float v : {0.3f, 0.6f, 0.8f}) add("curve", v, [&](Condition& c) { c.curve = v; });
  for (const float v : {0.85f, 0.7f}) add("squash", v, [&](Condition& c) { c.squash = v; });
  for (const float v : {0.4f, 0.2f, 0.12f}) add("contrast", v, [&](Condition& c) { c.contrast = v; });
  add("light on dark", 0, [&](Condition& c) { c.inverted = true; });
  add("mirrored", 0, [&](Condition& c) { c.mirrored = true; });
  for (const float v : {0.05f, 0.1f, 0.15f, 0.25f}) {
    add("one patch", v, [&](Condition& c) { c.patches = 1, c.patchSize = v; });
    add("four patches", v, [&](Condition& c) { c.patches = 4, c.patchSize = v; });
  }
  add("specks", 0, [&](Condition& c) { c.patches = 40, c.patchSize = 0.015f; });
  add("cut off", 0, [&](Condition& c) { c.cut = true; });
  return all;
}

/// Where a code lies in the frame.
struct Pose {
  const Image& code;
  const Condition& condition;
  PointF center;
  float cos;
  float sin;
  /// Perspective, per pixel from the centre.
  float tiltX;
  float tiltY;
  /// Half the code's diagonal in the frame.
  float radius;

  Pose(const Image& image, const Condition& c, float angle, Random& random)
      : code(image),
        condition(c),
        center{kWidth / 2.0f + random.Uniform(-0.5f, 0.5f), kHeight / 2.0f + random.Uniform(-0.5f, 0.5f)},
        cos(std::cos(angle)),
        sin(std::sin(angle)),
        radius(0.5f * std::hypot(static_cast<float>(image.width), static_cast<float>(image.height)) * c.scale) {
    const float direction = random.Uniform(0, 2 * static_cast<float>(M_PI));
    tiltX = c.tilt * std::cos(direction) / radius;
    tiltY = c.tilt * std::sin(direction) / radius;
  }

  /// Ignores the curve.
  PointF ToFrame(PointF p) const {
    float u = (p.x - static_cast<float>(code.width) / 2) * condition.scale;
    const float v = (p.y - static_cast<float>(code.height) / 2) * condition.scale * condition.squash;
    if (condition.mirrored) u = -u;
    const float x = cos * u - sin * v;
    const float y = sin * u + cos * v;
    const float w = 1 - tiltX * x - tiltY * y;
    return {center.x + x / w, center.y + y / w};
  }

  PointF ToCode(PointF p) const {
    const float x = p.x - center.x;
    const float y = p.y - center.y;
    const float w = 1 + tiltX * x + tiltY * y;
    float u = (cos * x + sin * y) / w;
    const float v = (cos * y - sin * x) / w / condition.squash;
    if (condition.curve > 0) {
      const float bend = radius / condition.curve;
      u = std::abs(u) < bend * 0.999f ? bend * std::asin(u / bend) : 1e6f;
    }
    if (condition.mirrored) u = -u;
    return {u / condition.scale + static_cast<float>(code.width) / 2,
            v / condition.scale + static_cast<float>(code.height) / 2};
  }
};

struct Rect {
  int x0;
  int y0;
  int x1;
  int y1;
};

/// The part of the frame the code can reach.
Rect Extent(const Pose& pose) {
  const float grow = 1.02f / std::max(0.3f, 1 - pose.condition.tilt) * pose.condition.scale / 2;
  const auto w = static_cast<float>(pose.code.width);
  const auto h = static_cast<float>(pose.code.height);
  const float ex = (w * std::abs(pose.cos) + h * std::abs(pose.sin)) * grow + 8;
  const float ey = (w * std::abs(pose.sin) + h * std::abs(pose.cos)) * grow + 8;
  return {std::max(0, static_cast<int>(pose.center.x - ex)), std::max(0, static_cast<int>(pose.center.y - ey)),
          std::min(kWidth, static_cast<int>(pose.center.x + ex)), std::min(kHeight, static_cast<int>(pose.center.y + ey))};
}

void Cover(std::vector<float>& frame, const Pose& pose, const Rect& at, Random& random) {
  const Condition& c = pose.condition;
  auto fill = [&](float x0, float y0, float x1, float y1, float value) {
    for (int y = std::max(0, static_cast<int>(y0)); y < std::min(kHeight, static_cast<int>(y1)); ++y) {
      for (int x = std::max(0, static_cast<int>(x0)); x < std::min(kWidth, static_cast<int>(x1)); ++x) {
        frame[static_cast<size_t>(y * kWidth + x)] = value;
      }
    }
  };
  const auto ex = static_cast<float>(at.x1 - at.x0) / 2;
  const auto ey = static_cast<float>(at.y1 - at.y0) / 2;
  for (int i = 0; i < c.patches; ++i) {
    const float size = c.patchSize * 2 * pose.radius;
    const float x = pose.center.x + random.Uniform(-0.9f, 0.9f) * ex;
    const float y = pose.center.y + random.Uniform(-0.9f, 0.9f) * ey;
    fill(x, y, x + size * random.Uniform(0.5f, 1.5f), y + size * random.Uniform(0.5f, 1.5f), i % 2 ? 20 : 250);
  }
  if (c.cut) {
    const float from = random.Uniform(-0.8f, 0.8f);
    if (random.Next() & 1) {
      fill(pose.center.x + from * ex, 0, kWidth, kHeight, 255);
    } else {
      fill(0, pose.center.y + from * ey, kWidth, kHeight, 255);
    }
  }
}

void Blur(std::vector<float>& frame, float sigma, const Rect& at) {
  const int reach = static_cast<int>(std::ceil(sigma * 3));
  std::vector<float> kernel;
  float sum = 0;
  for (int i = -reach; i <= reach; ++i) {
    kernel.push_back(std::exp(-static_cast<float>(i * i) / (2 * sigma * sigma)));
    sum += kernel.back();
  }
  for (float& k : kernel) k /= sum;
  auto pass = [&](const std::vector<float>& from, std::vector<float>& to, bool across) {
    for (int y = at.y0; y < at.y1; ++y) {
      for (int x = at.x0; x < at.x1; ++x) {
        float value = 0;
        for (int i = -reach; i <= reach; ++i) {
          const int sx = across ? std::clamp(x + i, 0, kWidth - 1) : x;
          const int sy = across ? y : std::clamp(y + i, 0, kHeight - 1);
          value += from[static_cast<size_t>(sy * kWidth + sx)] * kernel[static_cast<size_t>(i + reach)];
        }
        to[static_cast<size_t>(y * kWidth + x)] = value;
      }
    }
  };
  std::vector<float> half(frame);
  pass(frame, half, true);
  pass(half, frame, false);
}

/// The code as the camera sees it, lit from the right.
std::vector<uint8_t> Photograph(const Pose& pose, Random& random) {
  const Condition& c = pose.condition;
  const Rect at = Extent(pose);
  std::vector<float> frame(kWidth * kHeight, 255.0f);
  constexpr int kSamples = 3;
  for (int y = at.y0; y < at.y1; ++y) {
    for (int x = at.x0; x < at.x1; ++x) {
      int sum = 0;
      for (int i = 0; i < kSamples * kSamples; ++i) {
        const PointF p = pose.ToCode({static_cast<float>(x) + (static_cast<float>(i % kSamples) + 0.5f) / kSamples,
                                      static_cast<float>(y) + (static_cast<float>(i / kSamples) + 0.5f) / kSamples});
        const int sx = static_cast<int>(std::floor(p.x));
        const int sy = static_cast<int>(std::floor(p.y));
        const bool inside = sx >= 0 && sy >= 0 && sx < pose.code.width && sy < pose.code.height;
        sum += inside ? pose.code.pixels[static_cast<size_t>(sy * pose.code.width + sx)] : 255;
      }
      frame[static_cast<size_t>(y * kWidth + x)] = static_cast<float>(sum) / (kSamples * kSamples);
    }
  }
  Cover(frame, pose, at, random);
  if (c.blur > 0) Blur(frame, c.blur, at);

  // Fresh noise for every pixel would take longer than everything else.
  static const std::vector<float> noise = [] {
    Random source("noise");
    std::vector<float> values(1 << 16);
    for (float& v : values) v = source.Gaussian();
    return values;
  }();
  std::vector<uint8_t> out(frame.size());
  size_t offset = 0;
  for (size_t i = 0; i < frame.size(); ++i) {
    if (i % 256 == 0) offset = random.Next();
    const float ink = (c.inverted ? 255 - frame[i] : frame[i]) / 255 - 0.5f;
    const float light = 0.75f + 0.25f * static_cast<float>(i % kWidth) / kWidth;
    const float value = 255 * (0.5f + ink * c.contrast) * light + c.noise * noise[(offset + i) & 0xffff];
    out[i] = static_cast<uint8_t>(std::clamp(value, 0.0f, 255.0f));
  }
  return out;
}

/// An angle at which the whole code is in the frame.
float PickAngle(const Code& code, const Condition& c, Random& random) {
  float angle = 0;
  for (int i = 0; i < 50; ++i) {
    angle = random.Uniform(0, 2 * static_cast<float>(M_PI));
    const float across = std::abs(std::cos(angle)) * c.scale;
    const float down = std::abs(std::sin(angle)) * c.scale;
    const auto w = static_cast<float>(code.image.width);
    const auto h = static_cast<float>(code.image.height);
    if (w * across + h * down < kWidth && w * down + h * across < kHeight) break;
  }
  return angle;
}

/// How far the reported corners are from where the code was drawn, in pixels. A DotCode may
/// start at any corner: turned a quarter, it is a DotCode still.
float Misplacement(const Symbol& symbol, const Code& code, const Pose& pose) {
  float x0 = 1e9f, y0 = 1e9f, x1 = 0, y1 = 0;
  for (int y = 0; y < code.image.height; ++y) {
    for (int x = 0; x < code.image.width; ++x) {
      if (code.image.pixels[static_cast<size_t>(y * code.image.width + x)] >= 128) continue;
      x0 = std::min(x0, static_cast<float>(x));
      y0 = std::min(y0, static_cast<float>(y));
      x1 = std::max(x1, static_cast<float>(x + 1));
      y1 = std::max(y1, static_cast<float>(y + 1));
    }
  }
  const PointF corners[4] = {pose.ToFrame({x0, y0}), pose.ToFrame({x1, y0}), pose.ToFrame({x1, y1}), pose.ToFrame({x0, y1})};
  float best = 1e9f;
  for (int turn = 0; turn < (code.format == kDotCode ? 4 : 1); ++turn) {
    float worst = 0;
    for (int i = 0; i < 4; ++i) {
      const PointF p = symbol.corners[(i + turn) & 3];
      worst = std::max(worst, std::hypot(p.x - corners[i].x, p.y - corners[i].y));
    }
    best = std::min(best, worst);
  }
  return best;
}

void MeasureReads(const std::vector<Code>& codes, int tries) {
  const std::vector<Condition> conditions = Conditions();
  std::mutex mutex;
  InParallel(conditions.size() * codes.size(), [&](size_t k, Workspace& workspace) {
    const Condition& c = conditions[k / codes.size()];
    const Code& code = codes[k % codes.size()];
    // Too large for the frame at any angle.
    if (c.scale * static_cast<float>(code.image.width) > kWidth - 30 ||
        c.scale * static_cast<float>(code.image.height) > kHeight - 20) {
      return;
    }
    int read = 0;
    std::string problems;
    for (int i = 0; i < tries; ++i) {
      Random random(c.name + "/" + code.name + "/" + std::to_string(i));
      const Pose pose(code.image, c, PickAngle(code, c, random), random);
      const std::vector<uint8_t> frame = Photograph(pose, random);
      const Symbols found = Read(frame.data(), kWidth, kHeight, kWidth, Options{}, workspace);
      bool good = false;
      for (int s = 0; s < found.count; ++s) {
        const Symbol& symbol = found.items[s];
        const std::string hex = Hex(symbol.bytes, symbol.numBytes);
        if (symbol.format != code.format || symbol.isGS1 != code.isGS1 || hex != code.hex) {
          problems += "wrong\t" + c.name + "\t" + code.name + "\t" + std::to_string(symbol.format) + "\t" + hex + "\n";
          continue;
        }
        good = true;
        const float off = c.curve > 0 ? 0 : Misplacement(symbol, code, pose);
        if (off > 3 + 0.06f * pose.radius || symbol.isMirrored != c.mirrored || symbol.isInverted != c.inverted) {
          problems += "misplaced\t" + c.name + "\t" + code.name + "\t" + std::to_string(off) + "\n";
        }
      }
      read += good ? 1 : 0;
    }
    const std::lock_guard<std::mutex> lock(mutex);
    std::printf("read\t%s\t%s\t%d\t%d\n%s", c.name.c_str(), code.name.c_str(), read, tries, problems.c_str());
  });
}

// --- false ---

/// Each image as it is, then turned, scaled and grainy.
void CountFalseReads(const std::vector<std::string>& arguments, int tries) {
  std::mutex mutex;
  InParallel(arguments.size(), [&](size_t k, Workspace& workspace) {
    const Image image = LoadImage(arguments[k]);
    for (int i = 0; i < tries; ++i) {
      Random random(std::to_string(k) + "/" + std::to_string(i));
      Image view = image;
      if (i > 0) {
        view.width = 900;
        view.height = 700;
        view.pixels.resize(900 * 700);
        const float scale = std::exp2(random.Uniform(-1.5f, 1.5f));
        const float angle = random.Uniform(0, 2 * static_cast<float>(M_PI));
        const float dx = std::cos(angle) / scale;
        const float dy = std::sin(angle) / scale;
        const float cx = random.Uniform(0, static_cast<float>(image.width));
        const float cy = random.Uniform(0, static_cast<float>(image.height));
        const auto grain = static_cast<float>(i % 4) * 2.5f;
        for (int y = 0; y < view.height; ++y) {
          for (int x = 0; x < view.width; ++x) {
            const auto u = static_cast<float>(x - view.width / 2);
            const auto v = static_cast<float>(y - view.height / 2);
            const int sx = std::clamp(static_cast<int>(cx + dx * u + dy * v), 0, image.width - 1);
            const int sy = std::clamp(static_cast<int>(cy - dy * u + dx * v), 0, image.height - 1);
            const float value = image.pixels[static_cast<size_t>(sy * image.width + sx)] + random.Uniform(-grain, grain);
            view.pixels[static_cast<size_t>(y * view.width + x)] = static_cast<uint8_t>(std::clamp(value, 0.0f, 255.0f));
          }
        }
      }
      const Symbols found = Read(view.pixels.data(), view.width, view.height, view.width, Options{}, workspace);
      const std::lock_guard<std::mutex> lock(mutex);
      std::printf("frame\n");
      for (int s = 0; s < found.count; ++s) {
        const Symbol& symbol = found.items[s];
        std::printf("false\t%s\t%d\t%u\t%s\n", arguments[k].c_str(), i, static_cast<unsigned>(symbol.format),
                    Hex(symbol.bytes, symbol.numBytes).c_str());
      }
    }
  });
}

// --- speed ---

void MeasureSpeed(const std::vector<std::string>& arguments) {
  Workspace workspace;
  for (const std::string& argument : arguments) {
    const Image image = LoadImage(argument);
    std::vector<double> times;
    for (int i = 0; i < 25; ++i) {
      const auto start = std::chrono::steady_clock::now();
      Read(image.pixels.data(), image.width, image.height, image.width, Options{}, workspace);
      times.push_back(std::chrono::duration<double, std::milli>(std::chrono::steady_clock::now() - start).count());
    }
    std::sort(times.begin(), times.end());
    std::printf("time\t%.3f\n", times[times.size() / 2]);
  }
}

} // namespace

int main(int argc, char** argv) {
  const std::vector<std::string> arguments(argv + 1, argv + argc);
  const std::string mode = arguments.empty() ? "" : arguments[0];
  if (mode == "reads" && arguments.size() == 3) {
    MeasureReads(LoadCorpus(arguments[1]), std::atoi(arguments[2].c_str()));
  } else if (mode == "false" && arguments.size() > 2) {
    CountFalseReads({arguments.begin() + 2, arguments.end()}, std::atoi(arguments[1].c_str()));
  } else if (mode == "speed" && arguments.size() > 1) {
    MeasureSpeed({arguments.begin() + 1, arguments.end()});
  } else {
    std::fprintf(stderr, "usage: see the top of bench.cpp\n");
    return 2;
  }
  return 0;
}
