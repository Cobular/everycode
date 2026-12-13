// SPDX-License-Identifier: AGPL-3.0-or-later

#import "EVZxingImageReader.h"

#include "EverycodeZxing.hpp"

#include <exception>
#include <vector>

namespace {

NSString *ToNSString(const std::string &value) {
  NSString *string = [[NSString alloc] initWithBytes:value.data()
                                              length:value.size()
                                            encoding:NSUTF8StringEncoding];
  return string ?: @"";
}

NSData *ToNSData(const std::vector<uint8_t> &bytes) {
  return [NSData dataWithBytes:bytes.data() length:bytes.size()];
}

NSDictionary<NSString *, id> *ToDictionary(const everycode::zxing::Result &r) {
  NSMutableArray<NSNumber *> *position = [NSMutableArray arrayWithCapacity:8];
  for (int value : r.position) {
    [position addObject:@(value)];
  }
  return @{
    @"format" : ToNSString(r.format),
    @"symbology" : ToNSString(r.symbology),
    @"bytes" : ToNSData(r.bytes),
    @"bytesECI" : ToNSData(r.bytesECI),
    @"text" : ToNSString(r.text),
    @"contentType" : ToNSString(r.contentType),
    @"hasECI" : @(r.hasECI),
    @"ecLevel" : ToNSString(r.ecLevel),
    @"version" : ToNSString(r.version),
    @"symbologyIdentifier" : ToNSString(r.symbologyIdentifier),
    @"sequenceSize" : @(r.sequenceSize),
    @"sequenceIndex" : @(r.sequenceIndex),
    @"sequenceId" : ToNSString(r.sequenceId),
    @"isMirrored" : @(r.isMirrored),
    @"isInverted" : @(r.isInverted),
    @"position" : position,
    @"orientation" : @(r.orientation),
    @"extra" : ToNSString(r.extraJson),
    @"lineCount" : @(r.lineCount),
  };
}

void SetError(NSError **error, NSString *message) {
  if (error != nil) {
    *error = [NSError errorWithDomain:@"EverycodeZxing"
                                 code:1
                             userInfo:@{NSLocalizedDescriptionKey : message}];
  }
}

} // namespace

@implementation EVZxingImageReader

+ (NSString *)zxingVersion {
  return [NSString stringWithUTF8String:everycode::zxing::ZXingVersion()];
}

+ (nullable NSArray<NSDictionary<NSString *, id> *> *)readImage:(CGImageRef)image
                                                        formats:(NSArray<NSString *> *)formats
                                                      tryHarder:(BOOL)tryHarder
                                                      tryRotate:(BOOL)tryRotate
                                                      tryInvert:(BOOL)tryInvert
                                                   tryDownscale:(BOOL)tryDownscale
                                                     maxSymbols:(NSInteger)maxSymbols
                                                          error:(NSError **)error {
  const size_t width = CGImageGetWidth(image);
  const size_t height = CGImageGetHeight(image);
  if (width == 0 || height == 0) {
    SetError(error, @"The image is empty");
    return nil;
  }

  // Render to 8-bit grey on a white background: zxing reads luminance, and a transparent
  // background (common in generated PNGs) would otherwise turn black.
  std::vector<uint8_t> luminance(width * height);
  CGColorSpaceRef gray = CGColorSpaceCreateDeviceGray();
  CGContextRef context = CGBitmapContextCreate(luminance.data(), width, height, 8, width, gray,
                                               (CGBitmapInfo)kCGImageAlphaNone);
  CGColorSpaceRelease(gray);
  if (context == nil) {
    SetError(error, @"Could not allocate the image buffer");
    return nil;
  }
  CGContextSetGrayFillColor(context, 1.0, 1.0);
  CGContextFillRect(context, CGRectMake(0, 0, width, height));
  CGContextSetInterpolationQuality(context, kCGInterpolationNone);
  CGContextDrawImage(context, CGRectMake(0, 0, width, height), image);
  CGContextRelease(context);

  everycode::zxing::Options options;
  for (NSString *format in formats) {
    options.formats.emplace_back(format.UTF8String);
  }
  options.tryHarder = tryHarder;
  options.tryRotate = tryRotate;
  options.tryInvert = tryInvert;
  options.tryDownscale = tryDownscale;
  options.maxSymbols = static_cast<int>(maxSymbols);

  try {
    auto results = everycode::zxing::ReadLuminance(luminance.data(), static_cast<int>(width),
                                                   static_cast<int>(height), static_cast<int>(width), 0,
                                                   options);
    NSMutableArray<NSDictionary<NSString *, id> *> *out = [NSMutableArray arrayWithCapacity:results.size()];
    for (const auto &result : results) {
      [out addObject:ToDictionary(result)];
    }
    return out;
  } catch (const std::exception &e) {
    SetError(error, [NSString stringWithUTF8String:e.what()] ?: @"zxing-cpp failed");
    return nil;
  } catch (...) {
    SetError(error, @"zxing-cpp failed");
    return nil;
  }
}

@end
