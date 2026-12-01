package expo.modules.readingsession

import android.app.PendingIntent
import android.appwidget.AppWidgetManager
import android.appwidget.AppWidgetProvider
import android.content.ComponentName
import android.content.Context
import android.content.Intent
import android.graphics.Bitmap
import android.graphics.Color
import android.graphics.BitmapFactory
import android.net.Uri
import android.os.Bundle
import android.view.View
import android.widget.RemoteViews
import org.json.JSONObject
import java.io.File
import java.util.Calendar
import kotlin.math.min
import kotlin.math.sqrt

object HomeWidgets {
  private fun directory(context: Context) = File(context.filesDir, "home-widgets").apply { mkdirs() }
  private fun read(context: Context): JSONObject = try { JSONObject(File(directory(context), "state.json").readText()) } catch (_: Exception) { JSONObject() }
  private fun write(context: Context, state: JSONObject) {
    val file = android.util.AtomicFile(File(directory(context), "state.json"))
    val stream = file.startWrite()
    try { stream.write(state.toString().toByteArray()); file.finishWrite(stream) }
    catch (error: Exception) { file.failWrite(stream); throw error }
  }
  @Synchronized fun activate(context: Context, scope: String) {
    if (read(context).optString("scope") == scope) return
    directory(context).listFiles()?.forEach { it.delete() }
    write(context, JSONObject().put("scope", scope))
    refresh(context)
  }
  @Synchronized fun update(context: Context, scope: String, payload: String) {
    val state = read(context)
    if (state.optString("scope") != scope) return
    val previousBook = state.optJSONObject("data")?.optJSONObject("book")?.optString("id")
    val data = JSONObject(payload)
    if (previousBook != data.optJSONObject("book")?.optString("id")) File(directory(context), "cover.png").delete()
    state.put("data", data); write(context, state); refresh(context)
  }
  @Synchronized fun image(context: Context, scope: String, key: String, uri: String, identity: String) {
    if (key !in listOf("cover", "room", "library-small", "library-medium", "library-large", "library-tall", "library-wide")) return
    val parsed = if (uri.startsWith("/")) Uri.fromFile(File(uri)) else Uri.parse(uri)
    if (parsed.scheme != "file" || read(context).optString("scope") != scope) return
    val data = read(context).optJSONObject("data") ?: return
    val expected = if (key == "cover") data.optJSONObject("book")?.optString("id") else data.optString(if (key == "room") "roomKey" else "libraryKey")
    if (expected != identity) return
    val source = BitmapFactory.decodeFile(parsed.path) ?: return
    try {
      val ratio = min(1.0, 1024.0 / maxOf(source.width, source.height))
      val bitmap = Bitmap.createScaledBitmap(source, (source.width * ratio).toInt().coerceAtLeast(1), (source.height * ratio).toInt().coerceAtLeast(1), true)
      val file = android.util.AtomicFile(File(directory(context), "$key.png"))
      val output = file.startWrite()
      try { bitmap.compress(Bitmap.CompressFormat.PNG, 100, output); file.finishWrite(output) }
      catch (error: Exception) { file.failWrite(output); throw error }
      if (bitmap !== source) bitmap.recycle()
    } finally { source.recycle() }
    refresh(context)
  }
  fun refresh(context: Context) {
    val manager = AppWidgetManager.getInstance(context)
    for ((type, kind) in listOf(ReadingHomeWidget::class.java to "reading", LibraryHomeWidget::class.java to "library", RoomHomeWidget::class.java to "room")) {
      for (id in manager.getAppWidgetIds(ComponentName(context, type))) render(context, manager, id, kind)
    }
  }
  @Synchronized fun render(context: Context, manager: AppWidgetManager, id: Int, kind: String) {
    val data = read(context).optJSONObject("data") ?: JSONObject()
    val book = data.optJSONObject("book")
    val options = manager.getAppWidgetOptions(id)
    val width = options.getInt(AppWidgetManager.OPTION_APPWIDGET_MIN_WIDTH, 160)
    val height = options.getInt(AppWidgetManager.OPTION_APPWIDGET_MIN_HEIGHT, 160)
    val size = if (height >= 260) { if (width >= 240) "large" else "tall" }
      else if (width >= 240) { if (height >= 160) "medium" else "wide" } else "small"
    val views = RemoteViews(context.packageName, R.layout.nookly_home_widget)
    val background = data.optString(if (kind == "room") "roomBackground" else "background", "#F6EFE5")
    val foreground = data.optString(if (kind == "room") "roomForeground" else "foreground", "#32251F")
    try {
      views.setInt(R.id.widget_root, "setBackgroundColor", Color.parseColor(background))
      for (text in listOf(R.id.widget_title, R.id.widget_subtitle, R.id.widget_stats)) views.setTextColor(text, Color.parseColor(foreground))
    } catch (_: IllegalArgumentException) { /* Fall back to the native palette. */ }
    val title = if (kind == "library") "Minha biblioteca" else if (kind == "room") "Meu quarto" else book?.optString("title") ?: "Sua próxima leitura"
    views.setTextViewText(R.id.widget_title, title)
    views.setTextViewText(R.id.widget_subtitle, when (kind) {
      "reading" -> if (book != null) "${book.optInt("page")} de ${book.optInt("totalPages")} páginas" else "Escolha um livro na biblioteca."
      "library" -> "Abra o Nookly para preparar sua estante."
      else -> "Abra sua sala no Nookly."
    })
    val hasBook = kind == "reading" && book != null
    views.setViewVisibility(R.id.widget_progress, if (hasBook) View.VISIBLE else View.GONE)
    views.setProgressBar(R.id.widget_progress, 100, ((book?.optDouble("progress") ?: 0.0) * 100).toInt(), false)
    val currentWeek = data.optDouble("weekEnds") > System.currentTimeMillis() / 1000.0
    val currentYear = data.optInt("year") == Calendar.getInstance().get(Calendar.YEAR)
    val completed = if (currentYear) data.optInt("completed") else 0
    val target = if (currentYear) data.optInt("annualTarget") else 0
    views.setTextViewText(R.id.widget_stats, if (kind == "reading") "${if (currentWeek) data.optInt("weeklyPages") else 0} páginas · ${if (currentWeek) data.optInt("weeklyMinutes") else 0} min nesta semana"
      else "$completed livros concluídos no ano${if (target > 0) " · Meta: $completed de $target" else ""}")
    views.setViewVisibility(R.id.widget_stats, if (kind != "library" && size != "small" && (kind != "reading" || hasBook)) View.VISIBLE else View.GONE)
    val imageKey = if (kind == "library") "library-$size" else if (kind == "reading") "cover" else "room"
    val bitmap = thumbnail(File(directory(context), "$imageKey.png"))
    views.setViewVisibility(R.id.widget_image, if (kind != "library" && bitmap != null && (kind != "reading" || hasBook)) View.VISIBLE else View.GONE)
    views.setViewVisibility(R.id.widget_library_image, if (kind == "library" && bitmap != null) View.VISIBLE else View.GONE)
    if (bitmap != null) views.setImageViewBitmap(if (kind == "library") R.id.widget_library_image else R.id.widget_image, bitmap)
    views.setViewVisibility(R.id.widget_title, if (kind == "library" && bitmap != null) View.GONE else View.VISIBLE)
    views.setViewVisibility(R.id.widget_subtitle, if (kind != "reading" && bitmap != null) View.GONE else View.VISIBLE)
    val url = when (kind) { "library" -> "mybookroom://books?source=widget"; "reading" -> if (book != null) "mybookroom://book-progress?bookId=${Uri.encode(book.optString("id"))}&source=widget" else "mybookroom://books?source=widget"; else -> "mybookroom:///?source=widget" }
    val intent = Intent(Intent.ACTION_VIEW, Uri.parse(url)).setPackage(context.packageName).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_CLEAR_TOP)
    views.setOnClickPendingIntent(R.id.widget_root, PendingIntent.getActivity(context, id, intent, PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE))
    manager.updateAppWidget(id, views)
  }
  private fun thumbnail(file: File): Bitmap? {
    val bounds = BitmapFactory.Options().apply { inJustDecodeBounds = true }
    BitmapFactory.decodeFile(file.path, bounds)
    if (bounds.outWidth <= 0 || bounds.outHeight <= 0) return null
    val ratio = min(1.0, sqrt(160000.0 / (bounds.outWidth.toDouble() * bounds.outHeight)))
    val options = BitmapFactory.Options().apply { inSampleSize = (1 / ratio).toInt().coerceAtLeast(1) }
    val source = BitmapFactory.decodeFile(file.path, options) ?: return null
    val result = Bitmap.createScaledBitmap(source, (bounds.outWidth * ratio).toInt().coerceAtLeast(1), (bounds.outHeight * ratio).toInt().coerceAtLeast(1), true)
    if (result !== source) source.recycle()
    return result
  }
}
abstract class NooklyHomeWidget(private val kind: String) : AppWidgetProvider() {
  override fun onUpdate(context: Context, manager: AppWidgetManager, ids: IntArray) { ids.forEach { HomeWidgets.render(context, manager, it, kind) } }
  override fun onAppWidgetOptionsChanged(context: Context, manager: AppWidgetManager, id: Int, options: Bundle) { HomeWidgets.render(context, manager, id, kind) }
}
class ReadingHomeWidget : NooklyHomeWidget("reading")
class LibraryHomeWidget : NooklyHomeWidget("library")
class RoomHomeWidget : NooklyHomeWidget("room")
