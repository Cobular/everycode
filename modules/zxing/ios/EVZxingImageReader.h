// SPDX-License-Identifier: AGPL-3.0-or-later

#import <CoreGraphics/CoreGraphics.h>
#import <Foundation/Foundation.h>

NS_ASSUME_NONNULL_BEGIN

/// Objective-C face of the shared zxing-cpp shim, so Swift can call it without C++ interop.
@interface EVZxingImageReader : NSObject

/// The zxing-cpp version the module was built with, e.g. "3.2.0".
+ (NSString *)zxingVersion;

/// Decodes every symbol in `image` (drawn onto white, so transparent pixels read as light).
/// Each result is a dictionary with the keys of `NativeBarcode` in
/// src/specs/ZxingFrameReader.nitro.ts, except that `bytes` and `bytesECI` are NSData.
+ (nullable NSArray<NSDictionary<NSString *, id> *> *)readImage:(CGImageRef)image
                                                        formats:(NSArray<NSString *> *)formats
                                                      tryHarder:(BOOL)tryHarder
                                                      tryRotate:(BOOL)tryRotate
                                                      tryInvert:(BOOL)tryInvert
                                                   tryDownscale:(BOOL)tryDownscale
                                                     maxSymbols:(NSInteger)maxSymbols
                                                          error:(NSError **)error
    NS_SWIFT_NAME(read(_:formats:tryHarder:tryRotate:tryInvert:tryDownscale:maxSymbols:));

@end

NS_ASSUME_NONNULL_END
