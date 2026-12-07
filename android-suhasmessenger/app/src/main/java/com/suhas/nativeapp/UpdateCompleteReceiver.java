package com.suhas.nativeapp;

import android.app.DownloadManager;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.net.Uri;
import android.os.Build;
import androidx.core.app.NotificationCompat;
import androidx.core.app.NotificationManagerCompat;

/** When the update APK finishes downloading, try to open the installer; otherwise show a one-tap "Install now" notification. */
public final class UpdateCompleteReceiver extends BroadcastReceiver {
  @Override public void onReceive(Context c, Intent i) {
    if (!DownloadManager.ACTION_DOWNLOAD_COMPLETE.equals(i.getAction())) return;
    long id = i.getLongExtra(DownloadManager.EXTRA_DOWNLOAD_ID, -1);
    if (!UpdateInstaller.isOurDownload(c, id)) return;
    try {
      DownloadManager dm = (DownloadManager) c.getSystemService(Context.DOWNLOAD_SERVICE);
      Uri apk = dm.getUriForDownloadedFile(id);
      if (apk == null) return;
      PendingIntent tap = PendingIntent.getActivity(c, 880050, UpdateInstaller.installIntent(apk),
        PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
      if (Build.VERSION.SDK_INT >= 26) {
        NotificationChannel ch = new NotificationChannel("suhas_update_ready", "Update ready", NotificationManager.IMPORTANCE_HIGH);
        NotificationManager nm = c.getSystemService(NotificationManager.class);
        if (nm != null) nm.createNotificationChannel(ch);
      }
      NotificationCompat.Builder b = new NotificationCompat.Builder(c, "suhas_update_ready")
        .setSmallIcon(android.R.drawable.stat_sys_download_done)
        .setContentTitle("Software updated")
        .setContentText("Tap Install now to finish updating " + BuildConfig.APP_NAME + ".")
        .setPriority(NotificationCompat.PRIORITY_HIGH).setAutoCancel(true).setContentIntent(tap)
        .addAction(android.R.drawable.stat_sys_download_done, "Install now", tap);
      NotificationManagerCompat.from(c).notify(880051, b.build());
      try { c.startActivity(UpdateInstaller.installIntent(apk)); } catch (Exception ignored) { } // works when the app is in front
    } catch (SecurityException | IllegalStateException ignored) { }
  }
}
