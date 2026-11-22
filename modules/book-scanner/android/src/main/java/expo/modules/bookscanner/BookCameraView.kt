package expo.modules.bookscanner

import android.animation.ValueAnimator
import android.content.Context
import android.graphics.Canvas
import android.graphics.DashPathEffect
import android.graphics.Color
import android.graphics.Paint
import android.graphics.Path
import android.net.Uri
import android.view.View
import android.view.animation.DecelerateInterpolator
import androidx.camera.core.Camera
import androidx.camera.core.CameraSelector
import androidx.camera.core.ImageAnalysis
import androidx.camera.core.ImageCapture
import androidx.camera.core.ImageProxy
import androidx.camera.core.Preview
import androidx.camera.core.UseCaseGroup
import androidx.camera.lifecycle.ProcessCameraProvider
import androidx.camera.view.PreviewView
import androidx.core.content.ContextCompat
import androidx.core.view.doOnLayout
import androidx.lifecycle.LifecycleOwner
import expo.modules.kotlin.AppContext
import expo.modules.kotlin.viewevent.EventDispatcher
import expo.modules.kotlin.views.ExpoView
import java.io.File
import java.util.concurrent.Executors
import kotlin.math.abs

class BookCameraView(context: Context, appContext: AppContext) : ExpoView(context, appContext) {
  val onReady by EventDispatcher<Unit>()
  val onFailure by EventDispatcher<Unit>()
  val onPhoto by EventDispatcher<Map<String, Any>>()
  @Volatile var face = "cover"
  private val preview = PreviewView(context).apply { implementationMode = PreviewView.ImplementationMode.COMPATIBLE }
  private val outline = Outline(context)
  private val main = ContextCompat.getMainExecutor(context)
  private var provider: ProcessCameraProvider? = null
  private var camera: Camera? = null
  private var capture: ImageCapture? = null
  private var group: UseCaseGroup? = null
  private var analyzer: java.util.concurrent.ExecutorService? = null
  private var generation = 0
  private var torch = false

  init {
    addView(preview)
    addView(outline)
  }

  override val shouldUseAndroidLayout = true

  override fun onMeasure(widthMeasureSpec: Int, heightMeasureSpec: Int) {
    setMeasuredDimension(MeasureSpec.getSize(widthMeasureSpec), MeasureSpec.getSize(heightMeasureSpec))
    preview.measure(widthMeasureSpec, heightMeasureSpec)
    outline.measure(widthMeasureSpec, heightMeasureSpec)
  }

  override fun onLayout(changed: Boolean, left: Int, top: Int, right: Int, bottom: Int) {
    preview.layout(0, 0, width, height)
    outline.layout(0, 0, width, height)
  }

  override fun onAttachedToWindow() {
    super.onAttachedToWindow()
    val current = ++generation
    preview.doOnLayout {
      if (current != generation) return@doOnLayout
      val future = ProcessCameraProvider.getInstance(context)
      future.addListener({
        if (current != generation) return@addListener
        try {
          val owner = appContext.currentActivity as LifecycleOwner
          val cameraProvider = future.get()
          provider = cameraProvider
          val rotation = preview.display.rotation
          val finder = Preview.Builder().setTargetRotation(rotation).build()
          finder.surfaceProvider = preview.surfaceProvider
          val photo = ImageCapture.Builder().setTargetRotation(rotation)
            .setCaptureMode(ImageCapture.CAPTURE_MODE_MAXIMIZE_QUALITY).build()
          val frames = ImageAnalysis.Builder().setTargetRotation(rotation)
            .setBackpressureStrategy(ImageAnalysis.STRATEGY_KEEP_ONLY_LATEST).build()
          val executor = Executors.newSingleThreadExecutor()
          analyzer = executor
          var lastFrame = 0L
          frames.setAnalyzer(executor) { frame ->
            try {
              val now = android.os.SystemClock.elapsedRealtime()
              if (now - lastFrame >= 160) {
                lastFrame = now
                val corners = detectBookFrame(frame, face)
                main.execute { if (current == generation) outline.show(corners) }
              }
            } finally { frame.close() }
          }
          val useCases = UseCaseGroup.Builder().addUseCase(finder).addUseCase(photo).addUseCase(frames)
            .setViewPort(requireNotNull(preview.viewPort)).build()
          group = useCases
          camera = cameraProvider.bindToLifecycle(owner, CameraSelector.DEFAULT_BACK_CAMERA, useCases)
          camera?.cameraControl?.enableTorch(torch)
          capture = photo
          onReady(Unit)
        } catch (_: Exception) { onFailure(Unit) }
      }, main)
    }
  }

  override fun onDetachedFromWindow() {
    generation++
    group?.let { provider?.unbind(*it.useCases.toTypedArray()) }
    group = null
    analyzer?.shutdown()
    analyzer = null
    capture = null
    camera = null
    outline.show(null)
    super.onDetachedFromWindow()
  }

  fun setTorchEnabled(enabled: Boolean) {
    torch = enabled
    camera?.cameraControl?.enableTorch(enabled)
  }

  fun takePhoto() {
    val photo = capture ?: return onFailure(Unit)
    val file = File.createTempFile("book-capture-", ".jpg", context.cacheDir)
    val corners = outline.target?.toList().orEmpty()
    val current = generation
    photo.takePicture(ImageCapture.OutputFileOptions.Builder(file).build(), main,
      object : ImageCapture.OnImageSavedCallback {
        override fun onImageSaved(result: ImageCapture.OutputFileResults) {
          if (current == generation) onPhoto(mapOf("uri" to Uri.fromFile(file).toString(), "corners" to corners))
          else file.delete()
        }
        override fun onError(error: androidx.camera.core.ImageCaptureException) {
          file.delete()
          if (current == generation) onFailure(Unit)
        }
      })
  }

  private class Outline(context: Context) : View(context) {
    var target: FloatArray? = null
      private set
    private var points: FloatArray? = null
    private var opacity = 0f
    private var animator: ValueAnimator? = null
    private val path = Path()
    private val paint = Paint(Paint.ANTI_ALIAS_FLAG)

    private var previous: FloatArray? = null

    fun show(candidate: FloatArray?) {
      val last = previous
      previous = candidate
      val next = candidate?.takeIf { current ->
        last != null && current.indices.all { abs(current[it] - last[it]) < 0.025f }
      }
      if (next == null && target == null) return
      animator?.cancel()
      target = next
      val from = (if (opacity > 0) points else next) ?: next ?: return
      val to = next ?: from
      val startOpacity = opacity
      animator = ValueAnimator.ofFloat(0f, 1f).apply {
        duration = 150
        interpolator = DecelerateInterpolator()
        addUpdateListener {
          val t = it.animatedValue as Float
          points = FloatArray(8) { i -> from[i] + (to[i] - from[i]) * t }
          opacity = startOpacity + ((if (next == null) 0f else 1f) - startOpacity) * t
          invalidate()
        }
        start()
      }
    }

    override fun onDraw(canvas: Canvas) {
      val corners = points ?: return
      path.rewind()
      path.moveTo(corners[0] * width, corners[1] * height)
      for (i in 2..6 step 2) path.lineTo(corners[i] * width, corners[i + 1] * height)
      path.close()
      paint.pathEffect = null
      paint.style = Paint.Style.FILL
      paint.color = Color.argb((opacity * 42).toInt(), 176, 211, 148)
      canvas.drawPath(path, paint)
      paint.style = Paint.Style.STROKE
      paint.strokeJoin = Paint.Join.ROUND
      val density = resources.displayMetrics.density
      paint.pathEffect = DashPathEffect(floatArrayOf(7 * density, 5 * density), 0f)
      paint.strokeWidth = 2.5f * resources.displayMetrics.density
      paint.color = Color.argb((opacity * 255).toInt(), 209, 237, 184)
      canvas.drawPath(path, paint)
    }
  }
}

private fun detectBookFrame(frame: ImageProxy, face: String): FloatArray? {
  val area = frame.cropRect
  val plane = frame.planes.first()
  val buffer = plane.buffer
  val size = 96
  val rotation = frame.imageInfo.rotationDegrees
  val pixels = IntArray(size * size) { index ->
    val u = (index % size + 0.5f) / size
    val v = (index / size + 0.5f) / size
    val (x, y) = when (rotation) {
      90 -> v to 1 - u
      180 -> 1 - u to 1 - v
      270 -> 1 - v to u
      else -> u to v
    }
    val offset = (area.top + (y * area.height()).toInt()) * plane.rowStride +
      (area.left + (x * area.width()).toInt()) * plane.pixelStride
    if (offset < buffer.limit()) buffer.get(offset).toInt() and 255 else 0
  }
  fun edge(range: IntProgression, span: IntRange, vertical: Boolean): Int? {
    val stride = if (vertical) 1 else size
    return range.map { position ->
      position to span.count { along ->
        val i = if (vertical) along * size + position else position * size + along
        abs(pixels[i - stride] - pixels[i + stride]) >= (if ((face == "cover" || face == "back")) 25 else 18)
      }
    }.maxByOrNull { it.second }?.takeIf { it.second >= span.count() * 0.52 }?.first
  }
  val cover = (face == "cover" || face == "back")
  val left = edge(if (cover) 12..34 else 32..47, 29..67, true) ?: return null
  val right = edge(if (cover) 62..84 else 49..64, 29..67, true) ?: return null
  val inner = (left + 1) until right
  val top = edge(9..37, inner, false) ?: return null
  val bottom = edge(59..87, inner, false) ?: return null
  val rotated = rotation == 90 || rotation == 270
  val width = if (rotated) area.height() else area.width()
  val height = if (rotated) area.width() else area.height()
  val ratio = (right - left).toFloat() * width / ((bottom - top) * height)
  val accepted = when (face) {
    "cover", "back" -> 0.35f..1.4f
    "spine" -> 0.025f..0.32f
    else -> 0.025f..0.48f
  }
  if (ratio !in accepted) return null
  return floatArrayOf(left.toFloat(), top.toFloat(), right.toFloat(), top.toFloat(),
    right.toFloat(), bottom.toFloat(), left.toFloat(), bottom.toFloat()).apply {
    for (i in indices) this[i] /= size
  }
}
