package com.suhasgroup.app;

import android.Manifest;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.Context;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.net.Uri;
import android.os.Build;

import androidx.annotation.NonNull;
import androidx.core.app.NotificationCompat;
import androidx.core.app.NotificationManagerCompat;
import androidx.work.Constraints;
import androidx.work.NetworkType;
import androidx.work.PeriodicWorkRequest;
import androidx.work.WorkManager;
import androidx.work.Worker;
import androidx.work.WorkerParameters;

import org.json.JSONArray;
import org.json.JSONObject;

import java.io.BufferedReader;
import java.io.InputStream;
import java.io.InputStreamReader;
import java.net.HttpURLConnection;
import java.net.URL;
import java.util.concurrent.TimeUnit;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

public class UpdateCheckWorker extends Worker {
    private static final String CHANNEL_ID = "suhas_group_updates";
    private static final int NOTIFICATION_ID = 7101;
    private static final String RELEASES_API =
            "https://api.github.com/repos/suhasgroup/suhasgroup/releases/tags/suhas-group-native-latest";
    private static final String APK_NAME = "SuhasGroup.apk";

    public UpdateCheckWorker(@NonNull Context context, @NonNull WorkerParameters params) {
        super(context, params);
    }

    public static void schedule(Context context) {
        Constraints constraints = new Constraints.Builder()
                .setRequiredNetworkType(NetworkType.CONNECTED)
                .build();
        PeriodicWorkRequest request = new PeriodicWorkRequest.Builder(
                UpdateCheckWorker.class, 12, TimeUnit.HOURS)
                .setConstraints(constraints)
                .build();
        WorkManager.getInstance(context).enqueueUniquePeriodicWork(
                "suhas-group-update-check",
                androidx.work.ExistingPeriodicWorkPolicy.KEEP,
                request);
        WorkManager.getInstance(context).enqueueUniqueWork(
                "suhas-group-update-check-now",
                androidx.work.ExistingWorkPolicy.KEEP,
                new androidx.work.OneTimeWorkRequest.Builder(UpdateCheckWorker.class)
                        .setConstraints(constraints)
                        .build());
    }

    @NonNull
    @Override
    public Result doWork() {
        HttpURLConnection connection = null;
        try {
            connection = (HttpURLConnection) new URL(RELEASES_API).openConnection();
            connection.setRequestMethod("GET");
            connection.setConnectTimeout(12000);
            connection.setReadTimeout(12000);
            connection.setRequestProperty("Accept", "application/vnd.github+json");
            connection.setRequestProperty("User-Agent", "SUHAS-GROUP-Android-Updater");
            connection.setRequestProperty("X-GitHub-Api-Version", "2022-11-28");
            if (connection.getResponseCode() != 200) return Result.retry();

            StringBuilder body = new StringBuilder();
            try (InputStream stream = connection.getInputStream();
                 BufferedReader reader = new BufferedReader(new InputStreamReader(stream))) {
                String line;
                while ((line = reader.readLine()) != null) body.append(line);
            }

            JSONObject release = new JSONObject(body.toString());
            if (release.optBoolean("draft", false) || release.optBoolean("prerelease", false))
                return Result.success();

            Matcher matcher = Pattern.compile(
                    "SuhasGroup\\s+versionCode\\s*[:=]\\s*(\\d+)",
                    Pattern.CASE_INSENSITIVE).matcher(release.optString("body", ""));
            if (!matcher.find()) return Result.retry();
            int latestVersion = Integer.parseInt(matcher.group(1));
            if (latestVersion <= BuildConfig.VERSION_CODE) return Result.success();

            JSONArray assets = release.optJSONArray("assets");
            String apkUrl = null;
            if (assets != null) {
                for (int i = 0; i < assets.length(); i++) {
                    JSONObject asset = assets.optJSONObject(i);
                    if (asset != null && APK_NAME.equals(asset.optString("name"))) {
                        apkUrl = asset.optString("browser_download_url", null);
                        break;
                    }
                }
            }
            if (apkUrl == null || !apkUrl.startsWith(
                    "https://github.com/suhasgroup/suhasgroup/releases/download/")) {
                return Result.retry();
            }

            Context context = getApplicationContext();
            String prefKey = "notified_version";
            int lastNotified = context.getSharedPreferences("update", Context.MODE_PRIVATE)
                    .getInt(prefKey, 0);
            if (lastNotified >= latestVersion) return Result.success();
            if (!NotificationManagerCompat.from(context).areNotificationsEnabled())
                return Result.retry();
            if (Build.VERSION.SDK_INT >= 33 &&
                    context.checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS)
                            != PackageManager.PERMISSION_GRANTED) return Result.retry();

            createChannel(context);
            Intent openDownload = new Intent(Intent.ACTION_VIEW, Uri.parse(apkUrl));
            PendingIntent pendingIntent = PendingIntent.getActivity(
                    context, 7102, openDownload,
                    PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);

            NotificationCompat.Builder notification = new NotificationCompat.Builder(context, CHANNEL_ID)
                    .setSmallIcon(android.R.drawable.stat_sys_download_done)
                    .setContentTitle("Software Updated")
                    .setContentText("A new SUHAS GROUP version is available. Tap Install now.")
                    .setStyle(new NotificationCompat.BigTextStyle().bigText(
                            "A new SUHAS GROUP version is ready. Tap Install now to download the APK, then confirm Install in Android."))
                    .setPriority(NotificationCompat.PRIORITY_HIGH)
                    .setAutoCancel(true)
                    .setContentIntent(pendingIntent)
                    .addAction(0, "Install now", pendingIntent);
            NotificationManagerCompat.from(context).notify(NOTIFICATION_ID, notification.build());
            context.getSharedPreferences("update", Context.MODE_PRIVATE)
                    .edit().putInt(prefKey, latestVersion).apply();
            return Result.success();
        } catch (Exception ignored) {
            return Result.retry();
        } finally {
            if (connection != null) connection.disconnect();
        }
    }

    private void createChannel(Context context) {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O) return;
        NotificationManager manager =
                (NotificationManager) context.getSystemService(Context.NOTIFICATION_SERVICE);
        if (manager == null) return;
        NotificationChannel channel = new NotificationChannel(
                CHANNEL_ID, "SUHAS GROUP Software Updates", NotificationManager.IMPORTANCE_HIGH);
        channel.setDescription("Alerts when a new SUHAS GROUP app update is available.");
        manager.createNotificationChannel(channel);
    }
}
