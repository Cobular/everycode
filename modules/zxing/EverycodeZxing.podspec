Pod::Spec.new do |s|
  s.name           = 'EverycodeZxing'
  s.version        = '0.1.0'
  s.summary        = 'zxing-cpp barcode reader for Everycode (stills and VisionCamera frames)'
  s.homepage       = 'https://github.com/Cobular/everycode'
  s.license        = 'AGPL-3.0-or-later'
  s.author         = 'Everycode'
  s.platforms      = { :ios => '16.4' }
  s.source         = { git: '' }
  s.static_framework = true

  s.dependency 'ExpoModulesCore'
  # zxing-cpp's official CocoaPod, core library only. CocoaPods trunk stops at 2.2.0, so the
  # app's Podfile pins this to the v3.2.0 tag (see app.plugin.js). The pod's own Swift
  # wrapper (ZXIResult) drops bytesECI, version, isMirrored and isInverted, so we call the
  # core C++ API through cpp/EverycodeZxing.cpp instead.
  s.dependency 'zxing-cpp/Core'
  # Our own library (packages/jackalope), also from the app's Podfile.
  s.dependency 'Jackalope'
  # The VisionCamera frame-processor plugin is a pure C++ Nitro HybridObject.
  s.dependency 'NitroModules'

  s.source_files = [
    'ios/**/*.{h,m,mm,swift}',
    'cpp/**/*.{hpp,cpp}',
    # Nitrogen output for the C++ HybridObject. The Swift bridge files are left out on
    # purpose: the HybridObject is C++ only, so the pod needs no Swift/C++ interop.
    'nitrogen/generated/shared/**/*.{hpp,cpp}',
    'nitrogen/generated/ios/EverycodeZxingAutolinking.mm',
  ]
  s.public_header_files = 'ios/**/*.h'
  s.private_header_files = 'cpp/**/*.hpp', 'nitrogen/generated/shared/**/*.hpp'

  s.pod_target_xcconfig = {
    'DEFINES_MODULE' => 'YES',
    'CLANG_CXX_LANGUAGE_STANDARD' => 'c++20',
    # zxing-cpp's Point.h, Matrix.h… would otherwise resolve through Xcode's header maps to
    # React Native's react/renderer/graphics headers. List the include paths explicitly.
    'USE_HEADERMAP' => 'NO',
    'HEADER_SEARCH_PATHS' => [
      '"$(PODS_TARGET_SRCROOT)/ios"',
      '"$(PODS_ROOT)/zxing-cpp/core/src"',
      '"$(PODS_ROOT)/zxing-cpp/wrappers/ios/Sources/Wrapper"',
      '"$(PODS_ROOT)/Headers/Public/Jackalope"',
      '"$(PODS_TARGET_SRCROOT)/cpp"',
      '"$(PODS_TARGET_SRCROOT)/nitrogen/generated/shared/c++"',
    ].join(' '),
  }

  install_modules_dependencies(s) if respond_to?(:install_modules_dependencies, true)
end
