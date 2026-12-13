// SPDX-License-Identifier: AGPL-3.0-or-later
//
// JNI entry points: Nitro's HybridObject registration, and the still-image decoder used by
// ZxingModule.decodeImage.

#include <jni.h>

#include <exception>
#include <string>
#include <vector>

#include "EverycodeZxing.hpp"
#include "EverycodeZxingOnLoad.hpp"

namespace {

jbyteArray ToByteArray(JNIEnv* env, const std::vector<uint8_t>& bytes) {
  jbyteArray array = env->NewByteArray(static_cast<jsize>(bytes.size()));
  env->SetByteArrayRegion(array, 0, static_cast<jsize>(bytes.size()), reinterpret_cast<const jbyte*>(bytes.data()));
  return array;
}

// Strings cross as UTF-8 bytes: NewStringUTF expects modified UTF-8, which mangles NUL and
// characters outside the BMP.
jbyteArray ToUtf8(JNIEnv* env, const std::string& value) {
  return ToByteArray(env, std::vector<uint8_t>(value.begin(), value.end()));
}

void ThrowIllegalArgument(JNIEnv* env, const char* message) {
  jclass cls = env->FindClass("java/lang/IllegalArgumentException");
  if (cls != nullptr) {
    env->ThrowNew(cls, message);
  }
}

} // namespace

JNIEXPORT jint JNICALL JNI_OnLoad(JavaVM* vm, void*) {
  return margelo::nitro::everycodezxing::initialize(vm);
}

extern "C" JNIEXPORT jstring JNICALL Java_expo_modules_zxing_ZxingNative_zxingVersion(JNIEnv* env, jobject) {
  return env->NewStringUTF(everycode::zxing::ZXingVersion());
}

extern "C" JNIEXPORT jobjectArray JNICALL Java_expo_modules_zxing_ZxingNative_readLuminance(
    JNIEnv* env, jobject, jobject buffer, jint width, jint height, jint rowStride, jobjectArray formats,
    jboolean tryHarder, jboolean tryRotate, jboolean tryInvert, jboolean tryDownscale, jint maxSymbols) {
  auto* data = static_cast<const uint8_t*>(env->GetDirectBufferAddress(buffer));
  if (data == nullptr) {
    ThrowIllegalArgument(env, "zxing: the image buffer must be a direct ByteBuffer");
    return nullptr;
  }

  everycode::zxing::Options options;
  const jsize formatCount = formats == nullptr ? 0 : env->GetArrayLength(formats);
  for (jsize i = 0; i < formatCount; ++i) {
    auto name = static_cast<jstring>(env->GetObjectArrayElement(formats, i));
    const char* chars = env->GetStringUTFChars(name, nullptr);
    options.formats.emplace_back(chars);
    env->ReleaseStringUTFChars(name, chars);
    env->DeleteLocalRef(name);
  }
  options.tryHarder = tryHarder;
  options.tryRotate = tryRotate;
  options.tryInvert = tryInvert;
  options.tryDownscale = tryDownscale;
  options.maxSymbols = maxSymbols;

  std::vector<everycode::zxing::Result> results;
  try {
    results = everycode::zxing::ReadLuminance(data, width, height, rowStride, 0, options);
  } catch (const std::exception& e) {
    ThrowIllegalArgument(env, e.what());
    return nullptr;
  }

  jclass resultClass = env->FindClass("expo/modules/zxing/ZxingResult");
  jmethodID ctor = env->GetMethodID(resultClass, "<init>",
                                    "(Ljava/lang/String;Ljava/lang/String;[B[B[BLjava/lang/String;Z"
                                    "Ljava/lang/String;Ljava/lang/String;Ljava/lang/String;II[BZZ[II[BI)V");
  jobjectArray out = env->NewObjectArray(static_cast<jsize>(results.size()), resultClass, nullptr);
  for (size_t i = 0; i < results.size(); ++i) {
    const auto& r = results[i];
    // Each item creates about a dozen local refs; scope them so 255 symbols can't overflow
    // the local reference table.
    if (env->PushLocalFrame(32) != 0) {
      return nullptr;
    }
    jintArray position = env->NewIntArray(8);
    env->SetIntArrayRegion(position, 0, 8, reinterpret_cast<const jint*>(r.position));
    jobject item = env->NewObject(
        resultClass, ctor, env->NewStringUTF(r.format.c_str()), env->NewStringUTF(r.symbology.c_str()),
        ToByteArray(env, r.bytes), ToByteArray(env, r.bytesECI), ToUtf8(env, r.text),
        env->NewStringUTF(r.contentType.c_str()), static_cast<jboolean>(r.hasECI), env->NewStringUTF(r.ecLevel.c_str()),
        env->NewStringUTF(r.version.c_str()), env->NewStringUTF(r.symbologyIdentifier.c_str()),
        static_cast<jint>(r.sequenceSize), static_cast<jint>(r.sequenceIndex), ToUtf8(env, r.sequenceId),
        static_cast<jboolean>(r.isMirrored), static_cast<jboolean>(r.isInverted), position,
        static_cast<jint>(r.orientation), ToUtf8(env, r.extraJson), static_cast<jint>(r.lineCount));
    item = env->PopLocalFrame(item);
    env->SetObjectArrayElement(out, static_cast<jsize>(i), item);
    env->DeleteLocalRef(item);
  }
  return out;
}
