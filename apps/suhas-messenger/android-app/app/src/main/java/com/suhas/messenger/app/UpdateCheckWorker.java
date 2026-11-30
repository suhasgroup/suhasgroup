package com.suhas.messenger.app;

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

public class UpdateCheckWorker extends Worker {
    private static final String CHANNEL_ID = "suhas_messenger_updates";
    private static final int NOTIFICATION_ID = 7101;
    private static final String RELEASES_API =
            "https://api.github.com/repos/suhasgroupin-web/suhasgroup/releases/latest";

    public UpdateCheckWorker(@NonNull Context context, @NonNull WorkerParameters params) {
        super(context, params);
    }

    public static void schedule(Context context) {
        Constraints constraints = new Constraints.Builder()
                .setRequiredNetworkType(NetworkType.CONNECTED)
                .build();
        PeriodicWorkRequest request = new PeriodicWorkRequest.Builder(
                UpdateCheckWorker.class, 15, TimeUnit.MINUTES)
                .setConstraints(constraints)
                .build();
        WorkManager.getInstance(context).enqueueUniquePeriodicWork(
                "suhas-messenger-update-check",
                androidx.work.ExistingPeriodicWorkPolicy.KEEP,
                request);
    }

    @NonNull
    @Override
    public Result doWork() {
        HttpURLConnection connection = null;
        try {
            connection = (HttpURLConnection) new URL(RELEASES_API).openConnection();
            connection.setRequestMethod("GET");
            connection.setConnectTimeout(10000);
            connection.setReadTimeout(10000);
            connection.setRequestProperty("Accept", "application/vnd.github+json");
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

            JSONArray assets = release.optJSONArray("assets");
            if (assets == null) return Result.success();

            String apkUrl = null;
            for (int i = 0; i < assets.length(); i++) {
                JSONObject asset = assets.optJSONObject(i);
                if (asset == null) continue;
                String name = asset.optString("name", "");
                if (name.equalsIgnoreCase("SUHAS-Messenger.apk")) {
                    apkUrl = asset.optString("browser_download_url", null);
                    break;
                }
            }
            if (apkUrl == null || apkUrl.isEmpty()) return Result.success();

            String releaseTag = release.optString("tag_name", "");
            String versionCodeMarker = "versionCode:";
            String releaseBody = release.optString("body", "");
            int releaseVersionCode = parseVersionCode(releaseBody, versionCodeMarker);
            if (releaseVersionCode <= BuildConfig.VERSION_CODE) return Result.success();

            if (releaseVersionCode <= getApplicationContext().getSharedPreferences("update", 0).getInt("notified", 0)) return Result.success();
            showUpdateNotification(apkUrl, releaseTag);
            getApplicationContext().getSharedPreferences("update", 0).edit().putInt("notified", releaseVersionCode).apply();
            return Result.success();
        } catch (Exception ignored) {
            return Result.retry();
        } finally {
            if (connection != null) connection.disconnect();
        }
    }

    private int parseVersionCode(String body, String marker) {
        int index = body.indexOf(marker);
        if (index < 0) return -1;
        String tail = body.substring(index + marker.length()).trim();
        StringBuilder digits = new StringBuilder();
        for (int i = 0; i < tail.length(); i++) {
            char c = tail.charAt(i);
            if (Character.isDigit(c)) digits.append(c);
            else if (digits.length() > 0) break;
        }
        try { return Integer.parseInt(digits.toString()); }
        catch (Exception ignored) { return -1; }
    }

    private void showUpdateNotification(String apkUrl, String releaseTag) {
        Context context = getApplicationContext();
        NotificationManager manager =
                (NotificationManager) context.getSystemService(Context.NOTIFICATION_SERVICE);
        if (manager == null) return;

        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            NotificationChannel channel = new NotificationChannel(
                    CHANNEL_ID, "SUHAS Messenger Software Updates",
                    NotificationManager.IMPORTANCE_HIGH);
            channel.setDescription("Notifications when a new SUHAS Messenger version is available.");
            manager.createNotificationChannel(channel);
        }

        if (Build.VERSION.SDK_INT >= 33 &&
                context.checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS)
                        != PackageManager.PERMISSION_GRANTED) return;

        Intent openDownload = new Intent(Intent.ACTION_VIEW, Uri.parse(apkUrl));
        PendingIntent pendingIntent = PendingIntent.getActivity(
                context, 7102, openDownload,
                PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);

        NotificationCompat.Builder notification = new NotificationCompat.Builder(context, CHANNEL_ID)
                .setSmallIcon(android.R.drawable.stat_notify_sync_noanim)
                .setContentTitle("Software Updated")
                .setContentText("Install now — new SUHAS Messenger update (" + releaseTag + ").")
                .setStyle(new NotificationCompat.BigTextStyle()
                        .bigText("A new SUHAS Messenger update is available. Tap Install now to download and update."))
                .setLargeIcon(android.graphics.BitmapFactory.decodeResource(context.getResources(), R.drawable.ic_launcher_logo))
                .setPriority(NotificationCompat.PRIORITY_HIGH)
                .setAutoCancel(true)
                .setContentIntent(pendingIntent)
                .addAction(0, "Install now", pendingIntent);

        NotificationManagerCompat.from(context).notify(NOTIFICATION_ID, notification.build());
    }
}