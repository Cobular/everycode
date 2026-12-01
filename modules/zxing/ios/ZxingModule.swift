// SPDX-License-Identifier: AGPL-3.0-or-later

import ExpoModulesCore
import ImageIO

struct DecodeOptionsRecord: Record {
  @Field var formats: [String] = []
  @Field var tryHarder: Bool = true
  @Field var tryRotate: Bool = true
  @Field var tryInvert: Bool = true
  @Field var tryDownscale: Bool = true
  @Field var maxSymbols: Int = 0
}

final class ImageLoadException: GenericException<String>, @unchecked Sendable {
  override var reason: String {
    "Could not read an image at \(param)"
  }
}

final class DecodeException: GenericException<String>, @unchecked Sendable {
  override var reason: String {
    "zxing-cpp could not read the image: \(param)"
  }
}

public class ZxingModule: Module {
  public func definition() -> ModuleDefinition {
    Name("Zxing")

    Constant("zxingVersion") {
      EVZxingImageReader.zxingVersion()
    }

    AsyncFunction("decodeImage") { (uri: URL, options: DecodeOptionsRecord) -> [[String: Any]] in
      guard let image = Self.loadImage(uri) else {
        throw ImageLoadException(uri.absoluteString)
      }
      do {
        return try EVZxingImageReader.read(
          image,
          formats: options.formats,
          tryHarder: options.tryHarder,
          tryRotate: options.tryRotate,
          tryInvert: options.tryInvert,
          tryDownscale: options.tryDownscale,
          maxSymbols: options.maxSymbols
        )
      } catch {
        throw DecodeException(error.localizedDescription)
      }
    }
    .runOnQueue(.global(qos: .userInitiated))
  }

  /// Loads the image at full size with its EXIF orientation applied, so positions match
  /// the image as the user sees it.
  private static func loadImage(_ uri: URL) -> CGImage? {
    let url = uri.scheme == nil ? URL(fileURLWithPath: uri.path) : uri
    guard let source = CGImageSourceCreateWithURL(url as CFURL, nil),
      let properties = CGImageSourceCopyPropertiesAtIndex(source, 0, nil) as? [CFString: Any]
    else {
      return nil
    }
    let width = (properties[kCGImagePropertyPixelWidth] as? Int) ?? 0
    let height = (properties[kCGImagePropertyPixelHeight] as? Int) ?? 0
    let options: [CFString: Any] = [
      kCGImageSourceCreateThumbnailFromImageAlways: true,
      kCGImageSourceCreateThumbnailWithTransform: true,
      kCGImageSourceShouldCacheImmediately: true,
      kCGImageSourceThumbnailMaxPixelSize: max(width, height, 1),
    ]
    return CGImageSourceCreateThumbnailAtIndex(source, 0, options as CFDictionary)
  }
}
