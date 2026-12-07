package com.suhas.nativeapp;

import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.Context;
import android.content.Intent;
import android.os.Build;
import androidx.core.app.NotificationCompat;
import androidx.core.app.NotificationManagerCompat;
import androidx.work.Constraints;
import androidx.work.ExistingPeriodicWorkPolicy;
import androidx.work.ExistingWorkPolicy;
import androidx.work.NetworkType;
import androidx.work.OneTimeWorkRequest;
import androidx.work.PeriodicWorkRequest;
import androidx.work.WorkManager;
import androidx.work.Worker;
import androidx.work.WorkerParameters;
import org.json.JSONArray;
import org.json.JSONObject;
import java.io.BufferedReader;
import java.io.InputStreamReader;
import java.net.HttpURLConnection;
import java.net.URL;
import java.util.concurrent.TimeUnit;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

public final class UpdateNotifier {
  private static final String CHANNEL_ID = "suhas_app_updates";
  private static final String RELEASE_TAG = "native-apps-latest";
  private UpdateNotifier() {}

  public static void start(Context context, String appKey, String appName) {
    createChannel(context);
    Constraints network = new Constraints.Builder()
      .setRequiredNetworkType(NetworkType.CONNECTED).build();
    PeriodicWorkRequest periodic = new PeriodicWorkRequest.Builder(
      UpdateWorker.class, 12, TimeUnit.HOURS).setConstraints(network).build();
    WorkManager.getInstance(context).enqueueUniquePeriodicWork(
      "suhas-update-" + context.getPackageName(),
      ExistingPeriodicWorkPolicy.KEEP, periodic);
    OneTimeWorkRequest immediate = new OneTimeWorkRequest.Builder(UpdateWorker.class)
      .setConstraints(network)
      .setInputData(new androidx.work.Data.Builder().putString("appName", appName).build())
      .build();
    WorkManager.getInstance(context).enqueueUniqueWork(
      "suhas-update-check-" + context.getPackageName(),
      ExistingWorkPolicy.KEEP, immediate);
  }

  private static void createChannel(Context context) {
    if (Build.VERSION.SDK_INT >= 26) {
      NotificationChannel channel = new NotificationChannel(
        CHANNEL_ID, "Software updates", NotificationManager.IMPORTANCE_DEFAULT);
      channel.setDescription("Notifications when a new Suhas app version is available.");
      NotificationManager manager = context.getSystemService(NotificationManager.class);
      if (manager != null) manager.createNotificationChannel(channel);
    }
  }

  public static class UpdateWorker extends Worker {
    public UpdateWorker(Context context, WorkerParameters params) { super(context, params); }

    @Override public Result doWork() {
      Context context = getApplicationContext();
      String packageName = context.getPackageName();
      String appName = getInputData().getString("appName");
      if (appName == null || appName.isEmpty()) {
        appName = packageName.equals("com.suhasMessenger.app") ? "Suhas Messenger" : "Suhas Net";
      }
      String releaseName = packageName.equals("com.suhasMessenger.app") ? "SuhasMessenger" : "SuhasNet";
      try {
        Latest latest = fetchLatest(context);
        if (latest == null) return Result.retry();
        int latestVersion = latest.versionCode;
        android.content.pm.PackageInfo installedInfo =
          context.getPackageManager().getPackageInfo(packageName, 0);
        long installedVersion = Build.VERSION.SDK_INT >= 28
          ? installedInfo.getLongVersionCode() : installedInfo.versionCode;
        if (latestVersion <= installedVersion) return Result.success();
        String wantedApk = latest.apkName;
        String apkUrl = latest.apkUrl;

        String prefKey = "notified_" + packageName;
        int lastNotified = context.getSharedPreferences("suhas_update_state", Context.MODE_PRIVATE)
          .getInt(prefKey, 0);
        if (lastNotified >= latestVersion ||
            !NotificationManagerCompat.from(context).areNotificationsEnabled()) {
          return Result.success();
        }

        Intent download = new Intent(context, UpdateDownloadReceiver.class);
        download.setAction("com.suhas.nativeapp.DOWNLOAD_UPDATE");
        download.putExtra("apk_url", apkUrl);
        download.putExtra("apk_name", wantedApk.replace(".apk", "-v" + latestVersion + ".apk"));
        download.putExtra("app_name", appName);
        download.putExtra("version_code", latestVersion);
        PendingIntent pending = PendingIntent.getBroadcast(context, packageName.hashCode(), download,
          PendingIntent.FLAG_UPDATE_CURRENT |
          (Build.VERSION.SDK_INT >= 23 ? PendingIntent.FLAG_IMMUTABLE : 0));

        NotificationCompat.Builder notification = new NotificationCompat.Builder(context, CHANNEL_ID)
          .setSmallIcon(android.R.drawable.stat_sys_download_done)
          .setContentTitle("Software Updated")
          .setContentText("A new version of " + appName + " is ready to download.")
          .setPriority(NotificationCompat.PRIORITY_DEFAULT)
          .setAutoCancel(true)
          .setContentIntent(pending)
          .addAction(android.R.drawable.stat_sys_download_done, "Install Now", pending);

        NotificationManagerCompat.from(context).notify(packageName.hashCode(), notification.build());
        return Result.success();
      } catch (Exception error) {
        return Result.retry();
      }
    }
  }

  public static final class Latest {
    public int versionCode; public String apkUrl; public String apkName; public String versionName = "";
  }

  private static String httpGet(String u) throws Exception {
    HttpURLConnection c = (HttpURLConnection) new URL(u).openConnection();
    try {
      c.setRequestMethod("GET"); c.setConnectTimeout(10000); c.setReadTimeout(10000);
      c.setRequestProperty("Accept", "application/json"); c.setRequestProperty("User-Agent", "SUHAS-Android-Updater");
      c.setUseCaches(false);
      if (c.getResponseCode() != 200) return null;
      StringBuilder sb = new StringBuilder();
      try (BufferedReader r = new BufferedReader(new InputStreamReader(c.getInputStream()))) { String l; while ((l = r.readLine()) != null) sb.append(l); }
      return sb.toString();
    } finally { c.disconnect(); }
  }

  /** Latest published build for this app: Cloudflare Pages first (no rate limit), GitHub release as fallback. */
  public static Latest fetchLatest(Context context) {
    boolean messenger = context.getPackageName().equals("com.suhasMessenger.app");
    String apkName = messenger ? "SuhasMessenger.apk" : "SuhasNet.apk";
    String folder = messenger ? "suhasmess" : "suhasnet";
    try {
      String raw = httpGet("https://suhasgroup.pages.dev/" + folder + "/download/version.json?t=" + System.currentTimeMillis());
      if (raw != null) {
        JSONObject o = new JSONObject(raw);
        String url = o.optString("apk_url", "");
        int vc = o.optInt("versionCode", 0);
        if (vc > 0 && url.startsWith("https://suhasgroup.pages.dev/")) {
          Latest l = new Latest(); l.versionCode = vc; l.apkUrl = url; l.apkName = apkName; l.versionName = o.optString("versionName", "");
          return l;
        }
      }
    } catch (Exception ignored) { }
    try {
      String raw = httpGet("https://api.github.com/repos/suhasgroup/suhasgroup/releases/tags/" + RELEASE_TAG);
      if (raw == null) return null;
      JSONObject release = new JSONObject(raw);
      Matcher m = Pattern.compile(Pattern.quote(messenger ? "SuhasMessenger" : "SuhasNet") + "\\s+versionCode\\s*[:=]\\s*(\\d+)", Pattern.CASE_INSENSITIVE)
        .matcher(release.optString("body", ""));
      if (!m.find()) return null;
      JSONArray assets = release.optJSONArray("assets");
      if (assets == null) return null;
      for (int i = 0; i < assets.length(); i++) {
        JSONObject a = assets.optJSONObject(i);
        if (a != null && apkName.equals(a.optString("name"))) {
          Latest l = new Latest(); l.versionCode = Integer.parseInt(m.group(1)); l.apkUrl = a.optString("browser_download_url"); l.apkName = apkName;
          return l.apkUrl.startsWith("https://github.com/suhasgroup/suhasgroup/releases/download/") ? l : null;
        }
      }
    } catch (Exception ignored) { }
    return null;
  }

  /** Shows an "Update available" dialog when a newer build exists. Safe to call on every launch. */
  public static void promptIfNewer(final android.app.Activity activity) {
    new Thread(() -> {
      try {
        Latest l = fetchLatest(activity);
        if (l == null) return;
        android.content.pm.PackageInfo info = activity.getPackageManager().getPackageInfo(activity.getPackageName(), 0);
        long installed = Build.VERSION.SDK_INT >= 28 ? info.getLongVersionCode() : info.versionCode;
        if (l.versionCode <= installed) return;
        android.content.SharedPreferences sp = activity.getSharedPreferences("suhas_update_state", Context.MODE_PRIVATE);
        long now = System.currentTimeMillis();
        if (now - sp.getLong("prompt_at_" + l.versionCode, 0) < 6L * 3600 * 1000) return; // at most every 6 hours
        sp.edit().putLong("prompt_at_" + l.versionCode, now).apply();
        final String app = BuildConfig.APP_NAME;
        activity.runOnUiThread(() -> {
          if (activity.isFinishing()) return;
          new android.app.AlertDialog.Builder(activity)
            .setTitle("Update available")
            .setMessage("A new version of " + app + (l.versionName.isEmpty() ? "" : " (" + l.versionName + ")") + " is ready. Update now to get the latest calling and settings features.")
            .setPositiveButton("Update now", (d, w) -> {
              Intent i = new Intent(activity, UpdateDownloadReceiver.class).setAction("com.suhas.nativeapp.DOWNLOAD_UPDATE")
                .putExtra("apk_url", l.apkUrl).putExtra("apk_name", l.apkName.replace(".apk", "-v" + l.versionCode + ".apk"))
                .putExtra("app_name", app).putExtra("version_code", l.versionCode);
              activity.sendBroadcast(i);
            })
            .setNegativeButton("Later", null).show();
        });
      } catch (Exception ignored) { }
    }).start();
  }
}
