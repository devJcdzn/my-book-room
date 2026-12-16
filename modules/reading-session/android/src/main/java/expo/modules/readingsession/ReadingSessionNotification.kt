package expo.modules.readingsession

import android.Manifest
import android.app.Activity
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.graphics.BitmapFactory
import android.net.Uri
import android.os.Build
import expo.modules.interfaces.permissions.Permissions
import androidx.core.app.NotificationCompat
import androidx.core.app.NotificationManagerCompat
import androidx.core.content.ContextCompat
import org.json.JSONObject

internal object ReadingSessionNotification {
  private const val CHANNEL = "reading-session"
  private const val ID = 7241
  fun requestPermission(activity: Activity, permissions: Permissions?) {
    val preferences = activity.getSharedPreferences("nookly-reading-session", Context.MODE_PRIVATE)
    if (Build.VERSION.SDK_INT < 33 || ContextCompat.checkSelfPermission(activity, Manifest.permission.POST_NOTIFICATIONS) == PackageManager.PERMISSION_GRANTED || preferences.getBoolean("asked", false)) return
    if (permissions == null) return
    val context = activity.applicationContext
    activity.runOnUiThread {
      if (activity.isFinishing || activity.isDestroyed || preferences.getBoolean("asked", false)) return@runOnUiThread
      runCatching {
        permissions.askForPermissions({
          preferences.edit().putBoolean("asked", true).apply()
          // The first notification was skipped while the permission dialog was open.
          runCatching {
            val scope = ReadingSessionState.active(context)
            if (scope.isNotEmpty()) refresh(context, scope)
          }
        }, Manifest.permission.POST_NOTIFICATIONS)
      }
    }
  }
  private fun uri(scope: String, timer: JSONObject, revision: Long, action: String): Uri = Uri.Builder()
    .scheme("mybookroom").authority("reading-timer").appendQueryParameter("sessionId", timer.getString("id"))
    .appendQueryParameter("scope", scope).appendQueryParameter("revision", revision.toString()).appendQueryParameter("sessionAction", action).build()
  private fun pending(context: Context, scope: String, timer: JSONObject, revision: Long, action: String, activity: Boolean): PendingIntent {
    val flags = PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
    val intent = if (activity) requireNotNull(context.packageManager.getLaunchIntentForPackage(context.packageName)).apply {
      this.action = Intent.ACTION_VIEW; data = uri(scope, timer, revision, action)
      addFlags(Intent.FLAG_ACTIVITY_SINGLE_TOP or Intent.FLAG_ACTIVITY_CLEAR_TOP)
    } else Intent(context, ReadingSessionReceiver::class.java).apply { data = uri(scope, timer, revision, action) }
    return if (activity) PendingIntent.getActivity(context, 0, intent, flags) else PendingIntent.getBroadcast(context, 0, intent, flags)
  }
  fun refresh(context: Context, scope: String) {
    if (ReadingSessionState.active(context) != scope) return
    val manager = context.getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager
    if (Build.VERSION.SDK_INT >= 26) manager.createNotificationChannel(NotificationChannel(CHANNEL, "Sessão de leitura", NotificationManager.IMPORTANCE_LOW).apply {
      description = "Cronômetro e controles da sua leitura"; setSound(null, null); enableVibration(false)
    })
    val state = ReadingSessionState.read(context, scope)
    val timer = state.optJSONObject("timer")
    if (timer == null || timer.optString("phase") == "review") { manager.cancel(ID); return }
    if (Build.VERSION.SDK_INT >= 33 && ContextCompat.checkSelfPermission(context, Manifest.permission.POST_NOTIFICATIONS) != PackageManager.PERMISSION_GRANTED) return
    val running = timer.optString("phase") == "running"
    val elapsed = ReadingSessionState.elapsed(timer)
    val seconds = elapsed / 1000
    val text = if (running) "Lendo com Nookly" else "Pausada · %02d:%02d:%02d".format(seconds / 3600, seconds / 60 % 60, seconds % 60)
    val revision = state.getLong("revision")
    val icon = context.resources.getIdentifier("ic_reading_session", "drawable", context.packageName).takeIf { it != 0 } ?: android.R.drawable.ic_menu_agenda
    val notification = NotificationCompat.Builder(context, CHANNEL).setSmallIcon(icon)
      .setContentTitle(timer.getString("bookTitle")).setContentText(text)
      .setWhen(System.currentTimeMillis() - elapsed).setShowWhen(running).setUsesChronometer(running)
      .setOngoing(true).setOnlyAlertOnce(true).setSilent(true).setColor(0xff536149.toInt())
      .setVisibility(NotificationCompat.VISIBILITY_PRIVATE)
      .setContentIntent(pending(context, scope, timer, revision, "open", true))
      .addAction(if (running) android.R.drawable.ic_media_pause else android.R.drawable.ic_media_play, if (running) "Pausar" else "Continuar", pending(context, scope, timer, revision, if (running) "pause" else "resume", false))
      .addAction(android.R.drawable.ic_menu_close_clear_cancel, "Encerrar", pending(context, scope, timer, revision, "review", true))
    state.optString("coverPath").takeIf { it.isNotBlank() }?.let { BitmapFactory.decodeFile(it)?.let(notification::setLargeIcon) }
    NotificationManagerCompat.from(context).notify(ID, notification.build())
  }
  fun handle(context: Context, intent: Intent, reviewOnly: Boolean) {
    val uri = intent.data ?: return
    if (uri.scheme != "mybookroom" || uri.authority != "reading-timer") return
    val action = uri.getQueryParameter("sessionAction") ?: return
    if (if (reviewOnly) action != "review" else action !in listOf("pause", "resume")) return
    val scope = uri.getQueryParameter("scope") ?: return
    val id = uri.getQueryParameter("sessionId") ?: return
    val revision = uri.getQueryParameter("revision")?.toLongOrNull() ?: return
    ReadingSessionState.command(context, scope, revision, id, action, external = true)
    refresh(context, scope)
    ReadingSessionState.onChange?.invoke()
  }
}

class ReadingSessionReceiver : BroadcastReceiver() {
  override fun onReceive(context: Context, intent: Intent) {
    try { ReadingSessionNotification.handle(context, intent, false) } catch (_: Exception) { /* Keep the last durable session on storage failure. */ }
  }
}
