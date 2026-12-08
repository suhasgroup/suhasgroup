package com.suhas.nativeapp;

import android.app.DownloadManager;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.net.Uri;
import android.os.Environment;
import android.widget.Toast;
import androidx.core.app.NotificationManagerCompat;

public final class UpdateDownloadReceiver extends BroadcastReceiver {
  @Override public void onReceive(Context context, Intent intent) {
    if (!"com.suhas.nativeapp.DOWNLOAD_UPDATE".equals(intent.getAction())) return;

    String apkUrl = intent.getStringExtra("apk_url");
    String apkName = intent.getStringExtra("apk_name");
    String appName = intent.getStringExtra("app_name");
    String packageName = context.getPackageName();
    int versionCode = intent.getIntExtra("version_code", 0);

    if (apkUrl == null ||
        !apkUrl.startsWith("https://github.com/suhasgroup/suhasgroup/releases/download/") ||
        apkName == null || !apkName.endsWith(".apk")) {
      Toast.makeText(context, "Update link is invalid. Please try again later.", Toast.LENGTH_LONG).show();
      return;
    }

    try {
      DownloadManager manager = (DownloadManager) context.getSystemService(Context.DOWNLOAD_SERVICE);
      if (manager == null) throw new IllegalStateException("Android Download Manager is unavailable.");

      DownloadManager.Request request = new DownloadManager.Request(Uri.parse(apkUrl));
      request.setTitle((appName == null ? "SUHAS" : appName) + " update");
      request.setDescription("After download, tap the Android download notification to install.");
      request.setMimeType("application/vnd.android.package-archive");
      request.setNotificationVisibility(DownloadManager.Request.VISIBILITY_VISIBLE_NOTIFY_COMPLETED);
      request.setAllowedOverMetered(true);
      request.setAllowedOverRoaming(false);
      request.setDestinationInExternalFilesDir(context, Environment.DIRECTORY_DOWNLOADS, apkName);
      long downloadId = manager.enqueue(request);
      context.getSharedPreferences("suhas_update_state", Context.MODE_PRIVATE)
        .edit().putLong("download_id", downloadId).apply();

      if (versionCode > 0) {
        context.getSharedPreferences("suhas_update_state", Context.MODE_PRIVATE)
          .edit().putInt("notified_" + packageName, versionCode).apply();
      }
      NotificationManagerCompat.from(context).cancel(packageName.hashCode());
      Toast.makeText(context, "Update download started.", Toast.LENGTH_SHORT).show();
    } catch (Exception error) {
      Toast.makeText(context, "Could not start the update download. Please try again.", Toast.LENGTH_LONG).show();
    }
  }
}
