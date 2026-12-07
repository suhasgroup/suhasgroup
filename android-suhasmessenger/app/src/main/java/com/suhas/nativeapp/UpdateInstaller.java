package com.suhas.nativeapp;

import android.app.DownloadManager;
import android.content.Context;
import android.content.Intent;
import android.net.Uri;
import android.os.Build;
import android.os.Environment;
import android.provider.Settings;
import android.widget.Toast;

/** Downloads a new APK and opens Android's installer for it as soon as the download finishes. */
public final class UpdateInstaller {
  private UpdateInstaller() {}
  static final String STATE = "suhas_update_state";

  public static long startDownload(Context c, String apkUrl, String apkName, String appName, int versionCode) {
    if (apkUrl == null || apkName == null || !apkName.endsWith(".apk")) return -1;
    if (!(apkUrl.startsWith("https://github.com/suhasgroup/suhasgroup/releases/download/") || apkUrl.startsWith("https://suhasgroup.pages.dev/"))) return -1;
    try {
      DownloadManager dm = (DownloadManager) c.getSystemService(Context.DOWNLOAD_SERVICE);
      DownloadManager.Request r = new DownloadManager.Request(Uri.parse(apkUrl));
      r.setTitle((appName == null ? "SUHAS" : appName) + " update");
      r.setDescription("Downloading the latest version");
      r.setMimeType("application/vnd.android.package-archive");
      r.setNotificationVisibility(DownloadManager.Request.VISIBILITY_VISIBLE_NOTIFY_COMPLETED);
      r.setAllowedOverMetered(true);
      r.setDestinationInExternalFilesDir(c, Environment.DIRECTORY_DOWNLOADS, apkName);
      long id = dm.enqueue(r);
      c.getSharedPreferences(STATE, Context.MODE_PRIVATE).edit().putLong("download_id", id).putInt("download_version", versionCode).apply();
      return id;
    } catch (Exception e) { return -1; }
  }

  public static boolean isOurDownload(Context c, long id) {
    return id > 0 && id == c.getSharedPreferences(STATE, Context.MODE_PRIVATE).getLong("download_id", -2);
  }

  /** Opens the installer. Returns false if Android still needs the "install unknown apps" permission. */
  public static boolean install(Context c, long id) {
    try {
      android.content.SharedPreferences sp = c.getSharedPreferences(STATE, Context.MODE_PRIVATE);
      long now = System.currentTimeMillis();
      if (sp.getLong("install_id", -1) == id && now - sp.getLong("install_at", 0) < 15000) return true; // already opened
      sp.edit().putLong("install_id", id).putLong("install_at", now).apply();
      DownloadManager dm = (DownloadManager) c.getSystemService(Context.DOWNLOAD_SERVICE);
      Uri apk = dm.getUriForDownloadedFile(id);
      if (apk == null) return false;
      if (Build.VERSION.SDK_INT >= 26 && !c.getPackageManager().canRequestPackageInstalls()) {
        Toast.makeText(c, "Allow \"Install unknown apps\" for Suhas Messenger, then come back.", Toast.LENGTH_LONG).show();
        c.startActivity(new Intent(Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES, Uri.parse("package:" + c.getPackageName())).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK));
        return false;
      }
      c.startActivity(installIntent(apk));
      return true;
    } catch (Exception e) { return false; }
  }

  public static Intent installIntent(Uri apk) {
    return new Intent(Intent.ACTION_VIEW).setDataAndType(apk, "application/vnd.android.package-archive")
      .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_GRANT_READ_URI_PERMISSION);
  }
}
