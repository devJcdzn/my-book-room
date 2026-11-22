package expo.modules.bookscanner

import android.graphics.Bitmap
import android.graphics.BitmapFactory
import android.graphics.Canvas
import android.graphics.Color
import android.graphics.ColorMatrix
import android.graphics.ColorMatrixColorFilter
import android.graphics.Matrix
import android.graphics.Paint
import android.net.Uri
import com.google.mlkit.vision.common.InputImage
import com.google.mlkit.vision.text.TextRecognition
import com.google.mlkit.vision.text.latin.TextRecognizerOptions
import expo.modules.kotlin.Promise
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition
import java.io.File
import kotlin.math.abs
import kotlin.math.hypot
import kotlin.math.max
import kotlin.math.min

class BookScannerModule : Module() {
  override fun definition() = ModuleDefinition {
    Name("BookScanner")

    View(BookCameraView::class) {
      Events("onReady", "onFailure", "onPhoto")
      Prop("face") { view: BookCameraView, face: String -> view.face = face }
      Prop("torch") { view: BookCameraView, torch: Boolean -> view.setTorchEnabled(torch) }
      Prop("captureRequest") { view: BookCameraView, request: Int ->
        if (request > 0) view.takePhoto()
      }
    }

    Function("supportsLiveCamera") { true }

    AsyncFunction("inspect") { uri: String -> detectFramedRectangle(uri) }

    AsyncFunction("rectify") { uri: String, points: List<Double> ->
      require(points.size == 8 && points.all { it.isFinite() && it in 0.0..1.0 })
      val context = requireNotNull(appContext.reactContext)
      val image = requireNotNull(BitmapFactory.decodeFile(Uri.parse(uri).path))
      try {
        val source = FloatArray(8) { i -> (points[i] * if (i % 2 == 0) image.width else image.height).toFloat() }
        fun distance(a: Int, b: Int) = hypot(source[a] - source[b], source[a + 1] - source[b + 1])
        val width = max(distance(0, 2), distance(6, 4))
        val height = max(distance(0, 6), distance(2, 4))
        val scale = min(1f, 2000f / max(width, height))
        val w = (width * scale).toInt().coerceAtLeast(2)
        val h = (height * scale).toInt().coerceAtLeast(2)
        val target = floatArrayOf(0f, 0f, w.toFloat(), 0f, w.toFloat(), h.toFloat(), 0f, h.toFloat())
        val transform = Matrix()
        require(transform.setPolyToPoly(source, 0, target, 0, 4))
        val result = Bitmap.createBitmap(w, h, Bitmap.Config.ARGB_8888)
        try {
          val matrix = ColorMatrix(floatArrayOf(1.01f, 0f, 0f, 0f, -1.275f, 0f, 1.01f, 0f, 0f, -1.275f,
            0f, 0f, 1.01f, 0f, -1.275f, 0f, 0f, 0f, 1f, 0f))
          matrix.postConcat(ColorMatrix().apply { setSaturation(1.01f) })
          val paint = Paint(Paint.FILTER_BITMAP_FLAG).apply { colorFilter = ColorMatrixColorFilter(matrix) }
          Canvas(result).drawBitmap(image, transform, paint)
          val file = File.createTempFile("book-face-", ".jpg", context.cacheDir)
          file.outputStream().use { check(result.compress(Bitmap.CompressFormat.JPEG, 97, it)) }
          Uri.fromFile(file).toString()
        } finally { result.recycle() }
      } finally { image.recycle() }
    }

    AsyncFunction("recognize") { uri: String, promise: Promise ->
      val context = requireNotNull(appContext.reactContext)
      val image = InputImage.fromFilePath(context, Uri.parse(uri))
      val recognizer = TextRecognition.getClient(TextRecognizerOptions.DEFAULT_OPTIONS)
      recognizer.process(image)
        .addOnSuccessListener { text -> promise.resolve(text.textBlocks.flatMap { block -> block.lines.map { it.text } }) }
        .addOnFailureListener { error -> promise.reject("OCR_FAILED", error.message, error) }
        .addOnCompleteListener { recognizer.close() }
    }
  }

  // Conservative edge votes for a face aligned with the capture guide.
  private fun detectFramedRectangle(uri: String): List<Double>? {
    val path = Uri.parse(uri).path
    val source = BitmapFactory.decodeFile(path, BitmapFactory.Options().apply { inSampleSize = 4 }) ?: return null
    val size = 120
    val sample = Bitmap.createScaledBitmap(source, size, size, true)
    try {
      val pixels = IntArray(size * size)
      sample.getPixels(pixels, 0, size, 0, 0, size, size)
      val luminance = pixels.map { (Color.red(it) * 54 + Color.green(it) * 183 + Color.blue(it) * 19) / 256 }
      fun edge(from: IntProgression, vertical: Boolean): Int? {
        return from.firstOrNull { position ->
          (36..83).count { across ->
            val i = if (vertical) across * size + position else position * size + across
            val stride = if (vertical) 1 else size
            abs(luminance[i - stride] - luminance[i + stride]) >= 30
          } >= 29
        }
      }
      val left = edge(7..50, true) ?: return null
      val right = edge(112 downTo 69, true) ?: return null
      val top = edge(7..42, false) ?: return null
      val bottom = edge(112 downTo 77, false) ?: return null
      return listOf(left, top, right, top, right, bottom, left, bottom).map { it.toDouble() / size }
    } finally {
      if (sample !== source) sample.recycle()
      source.recycle()
    }
  }

}
