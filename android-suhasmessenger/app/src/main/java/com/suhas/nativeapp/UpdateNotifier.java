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
      HttpURLConnection connection = null;
      try {
        URL url = new URL("https://api.github.com/repos/suhasgroupin-web/suhasgroup/releases/tags/" + RELEASE_TAG);
        connection = (HttpURLConnection) url.openConnection();
        connection.setRequestMethod("GET");
        connection.setConnectTimeout(12000);
        connection.setReadTimeout(12000);
        connection.setRequestProperty("Accept", "application/vnd.github+json");
        connection.setRequestProperty("X-GitHub-Api-Version", "2022-11-28");
        connection.setRequestProperty("User-Agent", "SUHAS-Android-Updater");
        if (connection.getResponseCode() != 200) return Result.retry();

        StringBuilder response = new StringBuilder();
        try (BufferedReader reader = new BufferedReader(new InputStreamReader(connection.getInputStream()))) {
          String line;
          while ((line = reader.readLine()) != null) response.append(line);
        }
        JSONObject release = new JSONObject(response.toString());
        String releaseNotes = release.optString("body", "");
        Matcher matcher = Pattern.compile(
          Pattern.quote(releaseName) + "\\s+versionCode\\s*[:=]\\s*(\\d+)",
          Pattern.CASE_INSENSITIVE).matcher(releaseNotes);
        if (!matcher.find()) return Result.retry();
        int latestVersion = Integer.parseInt(matcher.group(1));
        android.content.pm.PackageInfo installedInfo =
          context.getPackageManager().getPackageInfo(packageName, 0);
        long installedVersion = Build.VERSION.SDK_INT >= 28
          ? installedInfo.getLongVersionCode() : installedInfo.versionCode;
        if (latestVersion <= installedVersion) return Result.success();

        JSONArray assets = release.optJSONArray("assets");
        String wantedApk = packageName.equals("com.suhasMessenger.app")
          ? "SuhasMessenger.apk" : "SuhasNet.apk";
        String apkUrl = null;
        if (assets != null) {
          for (int i = 0; i < assets.length(); i++) {
            JSONObject asset = assets.optJSONObject(i);
            if (asset != null && wantedApk.equals(asset.optString("name"))) {
              apkUrl = asset.optString("browser_download_url");
              break;
            }
          }
        }
        if (apkUrl == null || !apkUrl.startsWith("https://github.com/suhasgroupin-web/suhasgroup/releases/download/")) {
          return Result.retry();
        }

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
      } finally {
        if (connection != null) connection.disconnect();
      }
    }
  }
}
