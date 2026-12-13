// SPDX-License-Identifier: AGPL-3.0-or-later
package expo.modules.zxing

import androidx.annotation.Keep
import com.margelo.nitro.everycodezxing.EverycodeZxingOnLoad
import java.nio.ByteBuffer

/** One decoded symbol, built by the JNI layer (see cpp-adapter.cpp for the constructor). */
@Keep
class ZxingResult(
  val format: String,
  val symbology: String,
  val bytes: ByteArray,
  val bytesECI: ByteArray,
  textUtf8: ByteArray,
  val contentType: String,
  val hasECI: Boolean,
  val ecLevel: String,
  val version: String,
  val symbologyIdentifier: String,
  val sequenceSize: Int,
  val sequenceIndex: Int,
  sequenceIdUtf8: ByteArray,
  val isMirrored: Boolean,
  val isInverted: Boolean,
  val position: IntArray,
  val orientation: Int,
  extraUtf8: ByteArray,
  val lineCount: Int,
) {
  val text = String(textUtf8, Charsets.UTF_8)
  val sequenceId = String(sequenceIdUtf8, Charsets.UTF_8)
  val extra = String(extraUtf8, Charsets.UTF_8)

  fun toMap(): Map<String, Any> = mapOf(
    "format" to format,
    "symbology" to symbology,
    "bytes" to bytes,
    "bytesECI" to bytesECI,
    "text" to text,
    "contentType" to contentType,
    "hasECI" to hasECI,
    "ecLevel" to ecLevel,
    "version" to version,
    "symbologyIdentifier" to symbologyIdentifier,
    "sequenceSize" to sequenceSize,
    "sequenceIndex" to sequenceIndex,
    "sequenceId" to sequenceId,
    "isMirrored" to isMirrored,
    "isInverted" to isInverted,
    "position" to position.toList(),
    "orientation" to orientation,
    "extra" to extra,
    "lineCount" to lineCount,
  )
}

/** The JNI surface of libEverycodeZxing.so (zxing-cpp core plus the Nitro frame reader). */
object ZxingNative {
  init {
    // Loads libEverycodeZxing.so, whose JNI_OnLoad also registers the Nitro HybridObject.
    EverycodeZxingOnLoad.initializeNative()
  }

  /** Forces the library to load (and the frame reader to register) early. */
  fun load() = Unit

  external fun zxingVersion(): String

  external fun readLuminance(
    buffer: ByteBuffer,
    width: Int,
    height: Int,
    rowStride: Int,
    formats: Array<String>,
    tryHarder: Boolean,
    tryRotate: Boolean,
    tryInvert: Boolean,
    tryDownscale: Boolean,
    maxSymbols: Int,
  ): Array<ZxingResult>
}
