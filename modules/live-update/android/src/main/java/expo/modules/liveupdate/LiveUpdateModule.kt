package expo.modules.liveupdate

import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.content.Context
import android.content.Intent
import android.os.Build
import expo.modules.kotlin.exception.Exceptions
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition

private const val CHANNEL = "live"
private const val ID = 7011
private const val ARRIVED_DISMISS_MS = 5 * 60_000L

// One ongoing "on my way" notification. On Android 16+ it asks to be promoted (a Live Update: status-bar chip, lock screen,
// and Samsung's Now Bar on One UI 8). Anywhere else it is a normal ongoing notification with a progress bar, so nothing breaks.
class LiveUpdateModule : Module() {
  private val ctx: Context get() = appContext.reactContext ?: throw Exceptions.ReactContextLost()
  private val nm: NotificationManager get() = ctx.getSystemService(NotificationManager::class.java)

  override fun definition() = ModuleDefinition {
    Name("LiveUpdate")

    // True when the system will actually promote it (Android 16+, and the app is allowed to).
    Function("canPromote") {
      Build.VERSION.SDK_INT >= 36 && nm.canPostPromotedNotifications()
    }

    Function("show") { title: String, text: String, shortText: String, progress: Int, done: Boolean ->
      nm.createNotificationChannel(
        NotificationChannel(CHANNEL, "On my way", NotificationManager.IMPORTANCE_DEFAULT).apply {
          setSound(null, null)
          enableVibration(false)
        }
      )
      val open = ctx.packageManager.getLaunchIntentForPackage(ctx.packageName) ?: Intent()
      val tap = PendingIntent.getActivity(ctx, 0, open, PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT)
      // expo-notifications' "notification_icon" (set in app.json), else the launcher icon.
      val icon = ctx.resources.getIdentifier("notification_icon", "drawable", ctx.packageName).takeIf { it != 0 } ?: ctx.applicationInfo.icon
      val b = Notification.Builder(ctx, CHANNEL)
        .setSmallIcon(icon)
        .setContentTitle(title)
        .setContentText(text)
        .setContentIntent(tap)
        .setOngoing(!done)
        .setOnlyAlertOnce(true)
        .setCategory(Notification.CATEGORY_PROGRESS)
        .setVisibility(Notification.VISIBILITY_PUBLIC)
      if (done) b.setTimeoutAfter(ARRIVED_DISMISS_MS)
      if (Build.VERSION.SDK_INT >= 36) {
        b.setRequestPromotedOngoing(true).setShortCriticalText(shortText)
        b.setStyle(
          Notification.ProgressStyle()
            .setProgressSegments(listOf(Notification.ProgressStyle.Segment(100)))
            .setProgress(progress.coerceIn(0, 100))
        )
      } else {
        b.setProgress(100, progress.coerceIn(0, 100), false)
      }
      nm.notify(ID, b.build())
    }

    Function("hide") { nm.cancel(ID) }
  }
}
