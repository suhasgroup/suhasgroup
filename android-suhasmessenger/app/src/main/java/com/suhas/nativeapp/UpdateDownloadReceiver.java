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
        !(apkUrl.startsWith("https://github.com/suhasgroup/suhasgroup/releases/download/") ||
          apkUrl.startsWith("https://suhasgroup.pages.dev/")) ||
        apkName == null || !apkName.endsWith(".apk")) {
      Toast.makeText(context, "Update link is invalid. Please try again later.", Toast.LENGTH_LONG).show();
      return;
    }

    long id = UpdateInstaller.startDownload(context, apkUrl, apkName, appName, versionCode);
    if (id < 0) { Toast.makeText(context, "Could not start the update download. Please try again.", Toast.LENGTH_LONG).show(); return; }
    if (versionCode > 0) {
      context.getSharedPreferences("suhas_update_state", Context.MODE_PRIVATE)
        .edit().putInt("notified_" + packageName, versionCode).apply();
    }
    NotificationManagerCompat.from(context).cancel(packageName.hashCode());
    Toast.makeText(context, "Downloading update…", Toast.LENGTH_SHORT).show();
  }
}
