package com.suhas.nativeapp;

import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.Context;
import android.content.Intent;
import android.os.Build;
import android.widget.Toast;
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
  private static final String CHANNEL_ID = "suhas_app_update_alert_v2";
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
      ExistingWorkPolicy.REPLACE, immediate);
  }

  private static void createChannel(Context context) {
    if (Build.VERSION.SDK_INT >= 26) {
      NotificationChannel channel = new NotificationChannel(
        CHANNEL_ID, "System updates", NotificationManager.IMPORTANCE_HIGH);
      channel.setDescription("Alerts when a new SUHAS Messenger version is available.");
      channel.setLockscreenVisibility(android.app.Notification.VISIBILITY_PUBLIC);
      channel.setShowBadge(true);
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
        if (lastNotified >= latestVersion) return Result.success();

        // Notify the user first. Download starts only after the user taps Update Now.
        Intent update = new Intent(context, UpdateDownloadReceiver.class);
        update.setAction("com.suhas.nativeapp.DOWNLOAD_UPDATE");
        update.putExtra("apk_url", apkUrl);
        update.putExtra("apk_name", wantedApk.replace(".apk", "-v" + latestVersion + ".apk"));
        update.putExtra("app_name", appName);
        update.putExtra("version_code", latestVersion);
        PendingIntent action = PendingIntent.getBroadcast(
          context, packageName.hashCode(), update,
          PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
        NotificationCompat.Builder notice = new NotificationCompat.Builder(context, CHANNEL_ID)
          .setSmallIcon(com.suhas.nativeapp.R.mipmap.ic_launcher)
          .setContentTitle("System Updated")
          .setContentText("A new " + appName + " version is ready. Tap Update Now.")
          .setStyle(new NotificationCompat.BigTextStyle()
            .bigText("A new " + appName + " version is ready. Tap Update Now to download and install it."))
          .setPriority(NotificationCompat.PRIORITY_HIGH)
          .setVisibility(NotificationCompat.VISIBILITY_PUBLIC)
          .setCategory(NotificationCompat.CATEGORY_STATUS)
          .setAutoCancel(false)
          .setOnlyAlertOnce(true)
          .addAction(android.R.drawable.stat_sys_download_done, "Update Now", action)
          .setContentIntent(action);
        if (!NotificationManagerCompat.from(context).areNotificationsEnabled()) return Result.retry();
        NotificationManagerCompat.from(context).notify(packageName.hashCode(), notice.build());
        context.getSharedPreferences("suhas_update_state", Context.MODE_PRIVATE)
          .edit().putInt(prefKey, latestVersion).apply();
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
          showSheet(activity, l, app);
        });
      } catch (Exception ignored) { }
    }).start();
  }

  private static int dp(Context c, int v) { return (int) (v * c.getResources().getDisplayMetrics().density + .5f); }

  /** Branded bottom sheet, shown at the bottom of the screen. */
  static void showSheet(final android.app.Activity a, final Latest l, final String app) {
    final android.app.Dialog d = new android.app.Dialog(a);
    d.requestWindowFeature(android.view.Window.FEATURE_NO_TITLE);
    android.widget.LinearLayout box = new android.widget.LinearLayout(a);
    box.setOrientation(android.widget.LinearLayout.VERTICAL);
    box.setPadding(dp(a, 22), dp(a, 14), dp(a, 22), dp(a, 22));
    android.graphics.drawable.GradientDrawable bg = new android.graphics.drawable.GradientDrawable();
    bg.setColor(android.graphics.Color.WHITE);
    float r = dp(a, 24); bg.setCornerRadii(new float[]{r, r, r, r, 0, 0, 0, 0});
    box.setBackground(bg);
    android.view.View handle = new android.view.View(a);
    android.graphics.drawable.GradientDrawable hb = new android.graphics.drawable.GradientDrawable();
    hb.setColor(0xFFD0D5DD); hb.setCornerRadius(dp(a, 3));
    handle.setBackground(hb);
    android.widget.LinearLayout.LayoutParams hp = new android.widget.LinearLayout.LayoutParams(dp(a, 44), dp(a, 5));
    hp.gravity = android.view.Gravity.CENTER_HORIZONTAL; hp.bottomMargin = dp(a, 16);
    box.addView(handle, hp);
    android.widget.LinearLayout head = new android.widget.LinearLayout(a);
    head.setGravity(android.view.Gravity.CENTER_VERTICAL);
    android.widget.TextView badge = new android.widget.TextView(a);
    badge.setText("↑"); badge.setTextColor(android.graphics.Color.WHITE); badge.setTextSize(24); badge.setTypeface(null, android.graphics.Typeface.BOLD);
    badge.setGravity(android.view.Gravity.CENTER);
    android.graphics.drawable.GradientDrawable bb = new android.graphics.drawable.GradientDrawable();
    bb.setShape(android.graphics.drawable.GradientDrawable.OVAL); bb.setColor(0xFF0A66C2);
    badge.setBackground(bb);
    head.addView(badge, new android.widget.LinearLayout.LayoutParams(dp(a, 52), dp(a, 52)));
    android.widget.LinearLayout tx = new android.widget.LinearLayout(a);
    tx.setOrientation(android.widget.LinearLayout.VERTICAL); tx.setPadding(dp(a, 14), 0, 0, 0);
    android.widget.TextView t1 = new android.widget.TextView(a);
    t1.setText("System updated"); t1.setTextSize(20); t1.setTypeface(null, android.graphics.Typeface.BOLD); t1.setTextColor(0xFF101828);
    android.widget.TextView t2 = new android.widget.TextView(a);
    t2.setText(app + (l.versionName.isEmpty() ? "" : "  ·  v" + l.versionName)); t2.setTextSize(13); t2.setTextColor(0xFF667085);
    tx.addView(t1); tx.addView(t2);
    head.addView(tx);
    box.addView(head);
    android.widget.TextView msg = new android.widget.TextView(a);
    msg.setText("A new version is ready with improved calls, call settings and lock-screen ringing. Tap Install now, then confirm Install. Your chats and login stay as they are.");
    msg.setTextSize(14.5f); msg.setTextColor(0xFF344054); msg.setLineSpacing(0, 1.15f);
    msg.setPadding(0, dp(a, 14), 0, dp(a, 16));
    box.addView(msg);
    final android.widget.Button go = new android.widget.Button(a);
    go.setText("Update now"); go.setAllCaps(false); go.setTextColor(android.graphics.Color.WHITE); go.setTextSize(16); go.setTypeface(null, android.graphics.Typeface.BOLD);
    android.graphics.drawable.GradientDrawable gb = new android.graphics.drawable.GradientDrawable();
    gb.setColor(0xFF0A66C2); gb.setCornerRadius(dp(a, 14)); go.setBackground(gb);
    box.addView(go, new android.widget.LinearLayout.LayoutParams(-1, dp(a, 52)));
    android.widget.Button later = new android.widget.Button(a);
    later.setText("Later"); later.setAllCaps(false); later.setTextColor(0xFF475467); later.setBackgroundColor(0);
    later.setOnClickListener(v -> d.dismiss());
    box.addView(later, new android.widget.LinearLayout.LayoutParams(-1, dp(a, 46)));
    go.setOnClickListener(v -> {
      go.setEnabled(false); go.setText("Downloading…");
      final long id = UpdateInstaller.startDownload(a, l.apkUrl, l.apkName.replace(".apk", "-v" + l.versionCode + ".apk"), app, l.versionCode);
      if (id < 0) { go.setEnabled(true); go.setText("Update now"); Toast.makeText(a, "Could not start the download. Try again.", Toast.LENGTH_LONG).show(); return; }
      final android.content.BroadcastReceiver done = new android.content.BroadcastReceiver() {
        @Override public void onReceive(Context c, Intent i) {
          if (i.getLongExtra(android.app.DownloadManager.EXTRA_DOWNLOAD_ID, -1) != id) return;
          try { a.unregisterReceiver(this); } catch (Exception ignored) { }
          d.dismiss();
          UpdateInstaller.install(a, id);
        }
      };
      android.content.IntentFilter f = new android.content.IntentFilter(android.app.DownloadManager.ACTION_DOWNLOAD_COMPLETE);
      if (Build.VERSION.SDK_INT >= 33) a.registerReceiver(done, f, Context.RECEIVER_EXPORTED); else a.registerReceiver(done, f);
    });
    d.setContentView(box);
    android.view.Window w = d.getWindow();
    if (w != null) {
      w.setBackgroundDrawable(new android.graphics.drawable.ColorDrawable(0));
      w.setLayout(-1, -2);
      w.setGravity(android.view.Gravity.BOTTOM);
      w.setWindowAnimations(android.R.style.Animation_InputMethod);
      w.setDimAmount(0.45f);
    }
    d.show();
  }
}
