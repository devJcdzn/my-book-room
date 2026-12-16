package expo.modules.readingsession

import android.content.Context
import org.json.JSONObject
import java.text.SimpleDateFormat
import java.util.Date
import java.util.Locale
import java.util.TimeZone

internal object ReadingSessionState {
  var onChange: (() -> Unit)? = null
  private fun preferences(context: Context) = context.getSharedPreferences("nookly-reading-session", Context.MODE_PRIVATE)
  private fun entry(ledger: JSONObject, scope: String): JSONObject = ledger.optJSONObject("entries")?.optJSONObject(scope)
    ?: JSONObject().put("scope", scope).put("revision", 0).put("timer", JSONObject.NULL).put("pendingReview", false)
  private fun put(ledger: JSONObject, scope: String, state: JSONObject) {
    val entries = ledger.optJSONObject("entries") ?: JSONObject()
    entries.put(scope, state); ledger.put("entries", entries)
  }
  @Synchronized private fun <T> transaction(context: Context, readOnly: Boolean = false, action: (JSONObject) -> T): T {
    val preferences = preferences(context)
    val ledger = JSONObject(preferences.getString("ledger", "{}")!!)
    val result = action(ledger)
    if (!readOnly) check(preferences.edit().putString("ledger", ledger.toString()).commit()) { "Could not persist reading session" }
    return result
  }
  fun activate(context: Context, scope: String, legacy: String): JSONObject = transaction(context) { ledger ->
    val previous = ledger.optString("activeScope")
    if (previous.isNotEmpty() && previous != scope) {
      val old = entry(ledger, previous)
      val timer = old.optJSONObject("timer")
      if (timer?.optString("phase") == "running") {
        timer.put("elapsedMs", elapsed(timer)).put("phase", "paused"); timer.remove("segmentStartedAt")
        old.put("timer", timer).put("revision", old.optLong("revision") + 1)
        put(ledger, previous, old)
      }
    }
    val state = entry(ledger, scope)
    if (state.optLong("revision") == 0L) {
      state.put("revision", 1).put("timer", if (legacy == "null") JSONObject.NULL else JSONObject(legacy))
    }
    ledger.put("activeScope", scope); put(ledger, scope, state); state
  }
  fun read(context: Context, scope: String): JSONObject = transaction(context, readOnly = true) { entry(it, scope) }
  fun active(context: Context): String = transaction(context, readOnly = true) { it.optString("activeScope") }
  private fun formatter(fraction: Boolean = true) = SimpleDateFormat(if (fraction) "yyyy-MM-dd'T'HH:mm:ss.SSS'Z'" else "yyyy-MM-dd'T'HH:mm:ss'Z'", Locale.US).apply { timeZone = TimeZone.getTimeZone("UTC") }
  fun milliseconds(value: String): Long = try { formatter().parse(value)!!.time } catch (_: Exception) { formatter(false).parse(value)!!.time }
  fun elapsed(timer: JSONObject, now: Long = System.currentTimeMillis()): Long = timer.optLong("elapsedMs") +
    if (timer.optString("phase") == "running") (now - milliseconds(timer.getString("segmentStartedAt"))).coerceAtLeast(0) else 0
  fun command(context: Context, scope: String, revision: Long, id: String, action: String, payload: String = "null", external: Boolean = false): JSONObject = transaction(context) { ledger ->
    val state = entry(ledger, scope)
    if (ledger.optString("activeScope") != scope || state.optLong("revision") != revision) return@transaction state
    var timer = state.optJSONObject("timer")
    val now = System.currentTimeMillis()
    if (action == "start") {
      if (timer != null || payload == "null") return@transaction state
      val proposed = JSONObject(payload)
      if (proposed.optString("id") != id || proposed.optString("phase") != "running") return@transaction state
      timer = proposed
      state.remove("coverPath")
    } else {
      if (timer == null || timer.optString("id") != id) return@transaction state
      when (action) {
        "pause" -> {
          if (timer.optString("phase") != "running") return@transaction state
          timer.put("elapsedMs", elapsed(timer, now)).put("phase", "paused"); timer.remove("segmentStartedAt")
        }
        "resume" -> {
          if (timer.optString("phase") != "paused") return@transaction state
          timer.put("phase", "running").put("segmentStartedAt", formatter().format(Date(now)))
        }
        "review" -> {
          if (timer.optString("phase") !in listOf("running", "paused")) return@transaction state
          timer.put("elapsedMs", elapsed(timer, now)).put("phase", "review").put("endedAt", formatter().format(Date(now)))
          timer.remove("segmentStartedAt")
        }
        "return" -> {
          if (external || timer.optString("phase") != "review") return@transaction state
          timer.put("phase", "paused"); timer.remove("endedAt")
        }
        "clear" -> timer = null
        else -> return@transaction state
      }
    }
    state.put("timer", timer ?: JSONObject.NULL).put("revision", revision + 1).put("pendingReview", external && action == "review")
    put(ledger, scope, state); state
  }
  fun acknowledge(context: Context, scope: String, id: String) = transaction(context) { ledger ->
    val state = entry(ledger, scope)
    if (state.optJSONObject("timer")?.optString("id") == id) { state.put("pendingReview", false); put(ledger, scope, state) }
  }
  fun setCover(context: Context, scope: String, id: String, path: String) = transaction(context) { ledger ->
    val state = entry(ledger, scope)
    if (state.optJSONObject("timer")?.optString("id") == id) { state.put("coverPath", path); put(ledger, scope, state) }
  }
}
