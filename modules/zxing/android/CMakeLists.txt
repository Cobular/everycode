cmake_minimum_required(VERSION 3.22)
project(EverycodeZxing)

set(CMAKE_CXX_STANDARD 20)
set(CMAKE_CXX_STANDARD_REQUIRED ON)
set(CMAKE_CXX_VISIBILITY_PRESET hidden)
set(CMAKE_VISIBILITY_INLINES_HIDDEN ON)

# zxing-cpp core, readers only. The official Android artifact (io.github.zxing-cpp:android)
# ships a prebuilt .so that exports only its own JNI entry points and drops several Barcode
# fields, so we build the core from the same v3.2.0 release, the way its Android wrapper
# does (add_subdirectory(core) with ZXING_WRITERS=OFF).
set(ZXING_READERS ON CACHE BOOL "" FORCE)
set(ZXING_WRITERS OFF CACHE STRING "" FORCE)
set(ZXING_USE_BUNDLED_ZINT OFF CACHE BOOL "" FORCE)
include(FetchContent)
FetchContent_Declare(
  zxing_cpp
  URL https://github.com/zxing-cpp/zxing-cpp/archive/refs/tags/v3.2.0.tar.gz
  URL_HASH SHA256=0cf0921252cfdff4efacdeb2825429db3ca92b3aa5876c757c7495bb312768b6
  SOURCE_SUBDIR core
)
FetchContent_MakeAvailable(zxing_cpp)

# Our own library, for the codes zxing-cpp cannot read.
add_subdirectory(../../../packages/jackalope jackalope)

add_library(
  EverycodeZxing SHARED
  src/main/cpp/cpp-adapter.cpp
  ../cpp/EverycodeZxing.cpp
  ../cpp/HybridZxingFrameReader.cpp
  ../cpp/JackalopeBridge.cpp
)
target_include_directories(EverycodeZxing PRIVATE ../cpp)

# Nitrogen output for the ZxingFrameReader HybridObject (adds its sources, includes and the
# NitroModules, fbjni and React Native prefabs).
include(${CMAKE_SOURCE_DIR}/../nitrogen/generated/android/EverycodeZxing+autolinking.cmake)

find_library(LOG_LIB log)
target_link_libraries(EverycodeZxing ZXing::ZXing jackalope ${LOG_LIB} android)
target_link_options(EverycodeZxing PRIVATE "-Wl,-z,max-page-size=16384")
