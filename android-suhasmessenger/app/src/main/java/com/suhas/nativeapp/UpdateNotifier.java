package com.suhas.nativeapp;

import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.Context;
import android.content.Intent;
import android.net.Uri;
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
  private UpdateNotifier() {}

  public static void start(Context context, String releaseTag, String appName) {
    createChannel(context);
    Constraints network = new Constraints.Builder().setRequiredNetworkType(NetworkType.CONNECTED).build();
    PeriodicWorkRequest periodic = new PeriodicWorkRequest.Builder(UpdateWorker.class, 12, TimeUnit.HOURS)
      .setConstraints(network).build();
    WorkManager.getInstance(context).enqueueUniquePeriodicWork(
      "suhas-update-" + releaseTag, ExistingPeriodicWorkPolicy.KEEP, periodic);
    OneTimeWorkRequest immediate = new OneTimeWorkRequest.Builder(UpdateWorker.class)
      .setConstraints(network)
      .setInputData(new androidx.work.Data.Builder().putString("releaseTag", releaseTag).putString("appName", appName).build())
      .build();
    WorkManager.getInstance(context).enqueueUniqueWork(
      "suhas-update-check-" + releaseTag, ExistingWorkPolicy.KEEP, immediate);
  }

  private static void createChannel(Context context) {
    if (Build.VERSION.SDK_INT >= 26) {
      NotificationChannel channel = new NotificationChannel(CHANNEL_ID, "Software updates", NotificationManager.IMPORTANCE_DEFAULT);
      channel.setDescription("Notifications when a new Suhas app version is available.");
      NotificationManager manager = context.getSystemService(NotificationManager.class);
      if (manager != null) manager.createNotificationChannel(channel);
    }
  }

  public static class UpdateWorker extends Worker {
    public UpdateWorker(Context context, WorkerParameters params) { super(context, params); }

    @Override public Result doWork() {
      String tag = getInputData().getString("releaseTag");
      String appName = getInputData().getString("appName");
      if (tag == null) tag = getApplicationContext().getPackageName().equals("com.suhasMessenger.app") ? "suhasmessenger-latest" : "suhasnet-latest";
      if (appName == null) appName = getApplicationContext().getPackageName().equals("com.suhasMessenger.app") ? "Suhas Messenger" : "Suhas Net";
      HttpURLConnection connection = null;
      try {
        URL url = new URL("https://api.github.com/repos/suhasgroupin-web/suhasgroup/releases/tags/" + tag);
        connection = (HttpURLConnection) url.openConnection();
        connection.setRequestMethod("GET");
        connection.setConnectTimeout(12000);
        connection.setReadTimeout(12000);
        connection.setRequestProperty("Accept", "application/vnd.github+json");
        connection.setRequestProperty("X-GitHub-Api-Version", "2022-11-28");
        connection.setRequestProperty("User-Agent", "SUHAS-Android-Updater");
        if (connection.getResponseCode() != 200) return Result.retry();
        StringBuilder body = new StringBuilder();
        try (BufferedReader reader = new BufferedReader(new InputStreamReader(connection.getInputStream()))) {
          String line; while ((line = reader.readLine()) != null) body.append(line);
        }
        JSONObject release = new JSONObject(body.toString());
        Matcher matcher = Pattern.compile("versionCode\\s*[:=]\\s*(\\d+)").matcher(release.optString("body", ""));
        if (!matcher.find()) return Result.success();
        int latest = Integer.parseInt(matcher.group(1));
        int installed = getApplicationContext().getPackageManager().getPackageInfo(getApplicationContext().getPackageName(), 0).versionCode;
        if (latest <= installed) return Result.success();
        JSONArray assets = release.optJSONArray("assets");
        String wanted = getApplicationContext().getPackageName().equals("com.suhasMessenger.app") ? "SuhasMessenger.apk" : "SuhasNet.apk";
        String apkUrl = null;
        if (assets != null) for (int i = 0; i < assets.length(); i++) {
          JSONObject asset = assets.optJSONObject(i);
          if (asset != null && wanted.equals(asset.optString("name"))) { apkUrl = asset.optString("browser_download_url"); break; }
        }
        if (apkUrl == null || apkUrl.isEmpty()) return Result.retry();
        String prefKey = "notified_" + tag;
        int lastNotified = getApplicationContext().getSharedPreferences("suhas_update_state", Context.MODE_PRIVATE).getInt(prefKey, 0);
        if (lastNotified >= latest || !NotificationManagerCompat.from(getApplicationContext()).areNotificationsEnabled()) return Result.success();
        Intent install = new Intent(Intent.ACTION_VIEW, Uri.parse(apkUrl));
        install.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
        PendingIntent pending = PendingIntent.getActivity(getApplicationContext(), tag.hashCode(), install,
          PendingIntent.FLAG_UPDATE_CURRENT | (Build.VERSION.SDK_INT >= 23 ? PendingIntent.FLAG_IMMUTABLE : 0));
        NotificationCompat.Builder notification = new NotificationCompat.Builder(getApplicationContext(), CHANNEL_ID)
          .setSmallIcon(android.R.drawable.stat_sys_download_done)
          .setContentTitle("Software Updated")
          .setContentText("A new version of " + appName + " is ready.")
          .setPriority(NotificationCompat.PRIORITY_DEFAULT)
          .setAutoCancel(true)
          .setContentIntent(pending)
          .addAction(android.R.drawable.stat_sys_download_done, "Install Now", pending);
        NotificationManagerCompat.from(getApplicationContext()).notify(tag.hashCode(), notification.build());
        getApplicationContext().getSharedPreferences("suhas_update_state", Context.MODE_PRIVATE).edit().putInt(prefKey, latest).apply();
        return Result.success();
      } catch (Exception error) {
        return Result.retry();
      } finally {
        if (connection != null) connection.disconnect();
      }
    }
  }
}
