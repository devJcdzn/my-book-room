package expo.modules.readingsession

import android.graphics.Bitmap
import android.graphics.BitmapFactory
import android.net.Uri
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition
import java.io.File
import kotlin.math.min

class ReadingSessionModule : Module() {
  private val context get() = requireNotNull(appContext.reactContext)
  override fun definition() = ModuleDefinition {
    Name("ReadingSession")
    Events("onChange")
    Function("activateWidgets") { scope: String -> HomeWidgets.activate(context, scope) }
    Function("updateWidgets") { scope: String, payload: String -> HomeWidgets.update(context, scope, payload) }
    AsyncFunction("setWidgetImage") { scope: String, key: String, uri: String, identity: String -> HomeWidgets.image(context, scope, key, uri, identity) }
    OnCreate { ReadingSessionState.onChange = { sendEvent("onChange", emptyMap<String, Any>()) } }
    OnDestroy { ReadingSessionState.onChange = null }
    Function("activate") { scope: String, legacy: String ->
      val state = ReadingSessionState.activate(context, scope, legacy)
      try { ReadingSessionNotification.refresh(context, scope) } catch (_: Exception) {}
      state.toString()
    }
    Function("read") { scope: String -> ReadingSessionState.read(context, scope).toString() }
    Function("command") { scope: String, revision: Long, id: String, action: String, payload: String ->
      val state = ReadingSessionState.command(context, scope, revision, id, action, payload)
      try { ReadingSessionNotification.refresh(context, scope) } catch (_: Exception) {}
      state.toString()
    }
    Function("acknowledgeReview") { scope: String, id: String -> ReadingSessionState.acknowledge(context, scope, id) }
    Function("requestControls") { appContext.currentActivity?.let { ReadingSessionNotification.requestPermission(it, appContext.permissions) } }
    AsyncFunction("setCover") { scope: String, id: String, uri: String ->
      val parsed = Uri.parse(uri)
      if (parsed.scheme != "file") return@AsyncFunction
      val options = BitmapFactory.Options().apply { inJustDecodeBounds = true; inSampleSize = 1 }
      BitmapFactory.decodeFile(parsed.path, options)
      if (options.outWidth <= 0 || options.outHeight <= 0) return@AsyncFunction
      options.inJustDecodeBounds = false
      while (maxOf(options.outWidth, options.outHeight) / options.inSampleSize > 224) {
        options.inSampleSize *= 2
      }
      val bitmap = BitmapFactory.decodeFile(parsed.path, options) ?: return@AsyncFunction
      try {
        val ratio = min(80f / bitmap.width, 112f / bitmap.height)
        val thumb = Bitmap.createScaledBitmap(bitmap, (bitmap.width * ratio).toInt().coerceAtLeast(1), (bitmap.height * ratio).toInt().coerceAtLeast(1), true)
        val directory = File(context.filesDir, "reading-covers").apply { mkdirs() }
        val file = File(directory, id.replace(Regex("[^a-zA-Z0-9_-]"), "_") + ".png")
        file.outputStream().use { thumb.compress(Bitmap.CompressFormat.PNG, 100, it) }
        if (thumb !== bitmap) thumb.recycle()
        ReadingSessionState.setCover(context, scope, id, file.absolutePath)
        try { ReadingSessionNotification.refresh(context, scope) } catch (_: Exception) {}
      } finally { bitmap.recycle() }
    }
  }
}
