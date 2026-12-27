// SPDX-License-Identifier: AGPL-3.0-or-later
package expo.modules.zxing

import android.content.Context
import android.graphics.Bitmap
import android.graphics.BitmapFactory
import android.graphics.Matrix
import android.net.Uri
import androidx.exifinterface.media.ExifInterface
import expo.modules.kotlin.exception.CodedException
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition
import expo.modules.kotlin.records.Field
import expo.modules.kotlin.records.Record
import java.io.File
import java.io.InputStream
import java.nio.ByteBuffer

class DecodeOptionsRecord : Record {
  @Field val formats: List<String> = emptyList()
  @Field val tryHarder: Boolean = true
  @Field val tryRotate: Boolean = true
  @Field val tryInvert: Boolean = true
  @Field val tryDownscale: Boolean = true
  @Field val maxSymbols: Int = 0
}

class ImageLoadException(uri: String) : CodedException("Could not read an image at $uri")

class DecodeException(message: String?) : CodedException("zxing-cpp could not read the image: $message")

class ZxingModule : Module() {
  private val context: Context
    get() = requireNotNull(appContext.reactContext) { "React context is not available" }

  override fun definition() = ModuleDefinition {
    Name("Zxing")

    OnCreate {
      ZxingNative.load()
    }

    Constant("zxingVersion") {
      ZxingNative.zxingVersion()
    }

    AsyncFunction("imageSize") { uri: String ->
      val bounds = BitmapFactory.Options().apply { inJustDecodeBounds = true }
      runCatching { open(uri)?.use { BitmapFactory.decodeStream(it, null, bounds) } }
      if (bounds.outWidth <= 0 || bounds.outHeight <= 0) throw ImageLoadException(uri)
      val size = listOf(bounds.outWidth, bounds.outHeight)
      if (orientation(uri) >= ExifInterface.ORIENTATION_TRANSPOSE) size.reversed() else size
    }

    AsyncFunction("decodeImage") { uri: String, options: DecodeOptionsRecord ->
      val bitmap = loadBitmap(uri) ?: throw ImageLoadException(uri)
      val width = bitmap.width
      val height = bitmap.height
      val luminance = toLuminance(bitmap)
      bitmap.recycle()
      val results = try {
        ZxingNative.readLuminance(
          luminance,
          width,
          height,
          width,
          options.formats.toTypedArray(),
          options.tryHarder,
          options.tryRotate,
          options.tryInvert,
          options.tryDownscale,
          options.maxSymbols,
        )
      } catch (e: IllegalArgumentException) {
        throw DecodeException(e.message)
      }
      results.map { it.toMap() }
    }
  }

  private fun open(uri: String): InputStream? {
    val parsed = Uri.parse(uri)
    return when (parsed.scheme) {
      null -> File(uri).inputStream()
      "file" -> File(requireNotNull(parsed.path)).inputStream()
      else -> context.contentResolver.openInputStream(parsed)
    }
  }

  private fun orientation(uri: String): Int =
    runCatching {
      open(uri)?.use { ExifInterface(it).getAttributeInt(ExifInterface.TAG_ORIENTATION, ExifInterface.ORIENTATION_NORMAL) }
    }.getOrNull() ?: ExifInterface.ORIENTATION_NORMAL

  /** Decodes the image at full size with its EXIF orientation applied. */
  private fun loadBitmap(uri: String): Bitmap? {
    val bitmap = runCatching { open(uri)?.use { BitmapFactory.decodeStream(it) } }.getOrNull() ?: return null
    val matrix = Matrix()
    when (orientation(uri)) {
      ExifInterface.ORIENTATION_ROTATE_90 -> matrix.postRotate(90f)
      ExifInterface.ORIENTATION_ROTATE_180 -> matrix.postRotate(180f)
      ExifInterface.ORIENTATION_ROTATE_270 -> matrix.postRotate(270f)
      ExifInterface.ORIENTATION_FLIP_HORIZONTAL -> matrix.postScale(-1f, 1f)
      ExifInterface.ORIENTATION_FLIP_VERTICAL -> matrix.postScale(1f, -1f)
      ExifInterface.ORIENTATION_TRANSPOSE -> {
        matrix.postRotate(90f)
        matrix.postScale(-1f, 1f)
      }
      ExifInterface.ORIENTATION_TRANSVERSE -> {
        matrix.postRotate(270f)
        matrix.postScale(-1f, 1f)
      }
      else -> return bitmap
    }
    val rotated = Bitmap.createBitmap(bitmap, 0, 0, bitmap.width, bitmap.height, matrix, true)
    if (rotated !== bitmap) bitmap.recycle()
    return rotated
  }

  /**
   * 8-bit luminance in a direct buffer, composited onto white so transparent pixels (common
   * in generated PNGs) read as light. One row at a time to keep memory flat for big photos.
   */
  private fun toLuminance(bitmap: Bitmap): ByteBuffer {
    val width = bitmap.width
    val height = bitmap.height
    val out = ByteBuffer.allocateDirect(width * height)
    val row = IntArray(width)
    for (y in 0 until height) {
      bitmap.getPixels(row, 0, width, 0, y, width, 1)
      for (pixel in row) {
        val a = pixel ushr 24 and 0xff
        val r = pixel shr 16 and 0xff
        val g = pixel shr 8 and 0xff
        val b = pixel and 0xff
        // ITU-R BT.601 luma, then blend over white by alpha.
        val luma = (r * 306 + g * 601 + b * 117) shr 10
        out.put((255 - ((255 - luma) * a) / 255).toByte())
      }
    }
    out.rewind()
    return out
  }
}
