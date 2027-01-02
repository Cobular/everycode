Pod::Spec.new do |s|
  s.name           = 'Jackalope'
  s.version        = '0.1.0'
  s.summary        = 'Reads the barcodes zxing-cpp cannot'
  s.homepage       = 'https://github.com/Cobular/everycode'
  s.license        = 'AGPL-3.0-or-later'
  s.author         = 'Everycode'
  s.platforms      = { :ios => '16.4' }
  s.source         = { git: '' }

  s.source_files        = 'src/**/*.{hpp,cpp}'
  s.public_header_files = 'src/Jackalope.hpp'

  s.pod_target_xcconfig = {
    'CLANG_CXX_LANGUAGE_STANDARD' => 'c++20',
    # CocoaPods would build for size, and debug builds not optimised at all.
    'GCC_OPTIMIZATION_LEVEL' => '3',
  }
end
