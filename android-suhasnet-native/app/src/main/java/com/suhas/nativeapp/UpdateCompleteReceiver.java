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

/** Provides a one-tap Android installer action after the update APK has downloaded. */
public final class UpdateCompleteReceiver extends BroadcastReceiver {
  @Override public void onReceive(Context context, Intent intent) {
    if (!DownloadManager.ACTION_DOWNLOAD_COMPLETE.equals(intent.getAction())) return;
    long id = intent.getLongExtra(DownloadManager.EXTRA_DOWNLOAD_ID, -1);
    if (id <= 0 || id != context.getSharedPreferences("suhas_update_state", Context.MODE_PRIVATE)
        .getLong("download_id", -2)) return;
    try {
      DownloadManager manager = (DownloadManager) context.getSystemService(Context.DOWNLOAD_SERVICE);
      Uri apk = manager == null ? null : manager.getUriForDownloadedFile(id);
      if (apk == null) return;
      Intent install = new Intent(Intent.ACTION_VIEW)
        .setDataAndType(apk, "application/vnd.android.package-archive")
        .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_GRANT_READ_URI_PERMISSION);
      PendingIntent tap = PendingIntent.getActivity(context, 880050, install,
        PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
      if (Build.VERSION.SDK_INT >= 26) {
        NotificationChannel channel = new NotificationChannel(
          "suhas_update_ready", "Update ready", NotificationManager.IMPORTANCE_HIGH);
        NotificationManager nm = context.getSystemService(NotificationManager.class);
        if (nm != null) nm.createNotificationChannel(channel);
      }
      NotificationCompat.Builder notification = new NotificationCompat.Builder(context, "suhas_update_ready")
        .setSmallIcon(android.R.drawable.stat_sys_download_done)
        .setContentTitle("System updated")
        .setContentText("Tap Update now to install the latest Suhas Net version.")
        .setPriority(NotificationCompat.PRIORITY_HIGH)
        .setAutoCancel(true)
        .setContentIntent(tap)
        .addAction(android.R.drawable.stat_sys_download_done, "Update now", tap);
      NotificationManagerCompat.from(context).notify(880051, notification.build());
    } catch (Exception ignored) { }
  }
}
