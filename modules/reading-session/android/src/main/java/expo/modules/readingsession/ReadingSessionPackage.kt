package expo.modules.readingsession

import android.app.Activity
import android.content.Context
import android.content.Intent
import android.os.Bundle
import expo.modules.core.interfaces.Package
import expo.modules.core.interfaces.ReactActivityLifecycleListener

class ReadingSessionPackage : Package {
  override fun createReactActivityLifecycleListeners(activityContext: Context): List<ReactActivityLifecycleListener> = listOf(object : ReactActivityLifecycleListener {
    private fun receive(intent: Intent?) {
      if (intent == null) return
      try { ReadingSessionNotification.handle(activityContext, intent, true) } catch (_: Exception) {}
    }
    override fun onCreate(activity: Activity, savedInstanceState: Bundle?) { receive(activity.intent) }
    override fun onNewIntent(intent: Intent): Boolean { receive(intent); return false }
    override fun onResume(activity: Activity) {
      try {
        val scope = ReadingSessionState.active(activity)
        if (scope.isNotEmpty()) ReadingSessionNotification.refresh(activity, scope)
      } catch (_: Exception) {}
    }
  })
}
