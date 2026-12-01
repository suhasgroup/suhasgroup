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
import androidx.work.Data;
import androidx.work.ExistingPeriodicWorkPolicy;
import androidx.work.ExistingWorkPolicy;
import androidx.work.NetworkType;
import androidx.work.OneTimeWorkRequest;
import androidx.work.PeriodicWorkRequest;
import androidx.work.WorkManager;
import androidx.work.Worker;
import androidx.work.WorkerParameters;
import org.json.JSONObject;
import java.io.BufferedReader;
import java.io.InputStreamReader;
import java.net.HttpURLConnection;
import java.net.URL;
import java.util.concurrent.TimeUnit;

public final class UpdateNotifier {
  private static final String CHANNEL_ID = "suhas_app_updates";
  private UpdateNotifier() {}

  public static void start(Context context, String releaseTag, String appName) {
    createChannel(context);
    Data input = new Data.Builder().putString("releaseTag", releaseTag).putString("appName", appName).build();
    Constraints network = new Constraints.Builder().setRequiredNetworkType(NetworkType.CONNECTED).build();
    PeriodicWorkRequest periodic = new PeriodicWorkRequest.Builder(UpdateWorker.class, 12, TimeUnit.HOURS)
      .setConstraints(network).setInputData(input).build();
    WorkManager.getInstance(context).enqueueUniquePeriodicWork(
      "suhas-update-" + releaseTag, ExistingPeriodicWorkPolicy.KEEP, periodic);
    OneTimeWorkRequest immediate = new OneTimeWorkRequest.Builder(UpdateWorker.class)
      .setConstraints(network).setInputData(input).build();
    WorkManager.getInstance(context).enqueueUniqueWork(
      "suhas-update-check-" + releaseTag, ExistingWorkPolicy.REPLACE, immediate);
  }

  private static void createChannel(Context context) {
    if (Build.VERSION.SDK_INT >= 26) {
      NotificationChannel channel = new NotificationChannel(CHANNEL_ID, "Software updates", NotificationManager.IMPORTANCE_DEFAULT);
      channel.setDescription("Notifies you when a new Suhas app version is available.");
      NotificationManager manager = context.getSystemService(NotificationManager.class);
      if (manager != null) manager.createNotificationChannel(channel);
    }
  }

  public static class UpdateWorker extends Worker {
    public UpdateWorker(Context context, WorkerParameters params) { super(context, params); }

    @Override public Result doWork() {
      Context context = getApplicationContext();
      String tag = getInputData().getString("releaseTag");
      String appName = getInputData().getString("appName");
      String packageName = context.getPackageName();
      boolean messenger = "com.suhasmess.app".equals(packageName);
      if (tag == null) tag = messenger ? "suhasmessenger-latest" : "suhasnet-latest";
      if (appName == null) appName = messenger ? "Suhas Messenger" : "Suhas Net";
      String manifestPath = messenger ? "suhasmess" : "suhasnet";
      HttpURLConnection connection = null;
      try {
        URL url = new URL("https://suhasgroup.pages.dev/" + manifestPath + "/download/update.json");
        connection = (HttpURLConnection) url.openConnection();
        connection.setRequestMethod("GET");
        connection.setConnectTimeout(12000);
        connection.setReadTimeout(12000);
        connection.setRequestProperty("Accept", "application/json");
        connection.setRequestProperty("Cache-Control", "no-cache");
        if (connection.getResponseCode() != 200) return Result.retry();
        StringBuilder body = new StringBuilder();
        try (BufferedReader reader = new BufferedReader(new InputStreamReader(connection.getInputStream(), "UTF-8"))) {
          String line; while ((line = reader.readLine()) != null) body.append(line);
        }
        JSONObject update = new JSONObject(body.toString());
        int latest = update.optInt("versionCode", 0);
        String apkUrl = update.optString("apkUrl", "");
        if (latest <= 0 || apkUrl.isEmpty()) return Result.retry();
        Uri parsed = Uri.parse(apkUrl);
        if (!"https".equals(parsed.getScheme()) || !"suhasgroup.pages.dev".equals(parsed.getHost())) return Result.failure();
        int installed = context.getPackageManager().getPackageInfo(packageName, 0).versionCode;
        if (latest <= installed) return Result.success();
        String prefKey = "notified_" + tag;
        int lastNotified = context.getSharedPreferences("suhas_update_state", Context.MODE_PRIVATE).getInt(prefKey, 0);
        if (lastNotified >= latest || !NotificationManagerCompat.from(context).areNotificationsEnabled()) return Result.success();
        Intent install = new Intent(Intent.ACTION_VIEW, parsed);
        install.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
        PendingIntent pending = PendingIntent.getActivity(context, tag.hashCode(), install,
          PendingIntent.FLAG_UPDATE_CURRENT | (Build.VERSION.SDK_INT >= 23 ? PendingIntent.FLAG_IMMUTABLE : 0));
        NotificationCompat.Builder notification = new NotificationCompat.Builder(context, CHANNEL_ID)
          .setSmallIcon(android.R.drawable.stat_sys_download_done)
          .setContentTitle("Software Updated")
          .setContentText("A new version of " + appName + " is ready to install.")
          .setPriority(NotificationCompat.PRIORITY_DEFAULT)
          .setAutoCancel(true)
          .setContentIntent(pending)
          .addAction(android.R.drawable.stat_sys_download_done, "Install Now", pending);
        NotificationManagerCompat.from(context).notify(tag.hashCode(), notification.build());
        context.getSharedPreferences("suhas_update_state", Context.MODE_PRIVATE).edit().putInt(prefKey, latest).apply();
        return Result.success();
      } catch (Exception error) {
        return Result.retry();
      } finally {
        if (connection != null) connection.disconnect();
      }
    }
  }
}
