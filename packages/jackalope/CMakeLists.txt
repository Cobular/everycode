cmake_minimum_required(VERSION 3.22)
project(Jackalope CXX)

add_library(
  jackalope STATIC
  src/Core.cpp
  src/DotCode.cpp
  src/HanXin.cpp
  src/Image.cpp
  src/Jackalope.cpp
  src/Postal.cpp
)
target_include_directories(jackalope PUBLIC src)
target_compile_features(jackalope PUBLIC cxx_std_20)
target_compile_options(jackalope PRIVATE -O3)
set_target_properties(
  jackalope PROPERTIES
  POSITION_INDEPENDENT_CODE ON
  CXX_VISIBILITY_PRESET hidden
  VISIBILITY_INLINES_HIDDEN ON
)
