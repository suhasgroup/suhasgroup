package com.suhas.nativeapp;

import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.KeyguardManager;
import android.app.PendingIntent;
import android.app.Service;
import android.content.Context;
import android.content.Intent;
import android.content.pm.ServiceInfo;
import android.media.AudioAttributes;
import android.media.AudioManager;
import android.media.MediaPlayer;
import android.media.RingtoneManager;
import android.net.Uri;
import android.os.Build;
import android.os.Handler;
import android.os.IBinder;
import android.os.Looper;
import android.os.PowerManager;
import android.os.VibrationEffect;
import android.os.Vibrator;
import java.io.File;
import java.io.FileOutputStream;
import java.io.InputStream;
import androidx.core.app.NotificationCompat;
import androidx.core.app.Person;

/** Foreground service that rings (looping ringtone + vibration) and wakes the screen for an incoming call. */
public class CallRingService extends Service {
  public static final String ACTION_START = "com.suhas.nativeapp.RING_START";
  public static final String ACTION_STOP = "com.suhas.nativeapp.RING_STOP";
  public static final int NOTIFICATION_ID = 880041;
  private static final String RING_CHANNEL = "suhas_messenger_ring_v4";
  private static final String FOREGROUND_CHANNEL = "suhas_messenger_active_call_v1";

  private MediaPlayer player;
  private Vibrator vibrator;
  private PowerManager.WakeLock wake;
  private final Handler handler = new Handler(Looper.getMainLooper());
  private final Runnable stopper = this::shutdown;

  public static void stop(Context c) {
    try { c.stopService(new Intent(c, CallRingService.class)); } catch (Exception ignored) { }
    try { ((NotificationManager) c.getSystemService(NOTIFICATION_SERVICE)).cancel(NOTIFICATION_ID); } catch (Exception ignored) { }
  }

  @Override public IBinder onBind(Intent i) { return null; }

  @Override public int onStartCommand(Intent intent, int flags, int startId) {
    if (intent == null || ACTION_STOP.equals(intent.getAction())) { shutdown(); return START_NOT_STICKY; }
    handler.removeCallbacksAndMessages(null); stopPlayer();
    try { if (vibrator != null) vibrator.cancel(); } catch (Exception ignored) { }
    String callId = intent.getStringExtra("call_id");
    String callerId = intent.getStringExtra("caller_id");
    String caller = intent.getStringExtra("caller_name");
    String type = intent.getStringExtra("call_type");
    boolean test = intent.getBooleanExtra("test", false);
    // When Messenger is already visible, show the incoming call inside that
    // activity and keep only a quiet foreground-service notification.
    boolean screenInteractive = true;
    boolean keyguardLocked = false;
    try {
      PowerManager screenPower = (PowerManager) getSystemService(POWER_SERVICE);
      screenInteractive = screenPower != null && screenPower.isInteractive();
      KeyguardManager keyguard = (KeyguardManager) getSystemService(KEYGUARD_SERVICE);
      keyguardLocked = keyguard != null && keyguard.isKeyguardLocked();
    } catch (Exception e) {
      android.util.Log.w("SuhasMessenger", "Could not determine lock-screen state; using safe full-screen call alert", e);
      screenInteractive = false;
      keyguardLocked = true;
    }
    // Never treat a paused/locked/off-screen activity as foreground. Android blocks
    // background startActivity, so those states must use the full-screen call intent.
    boolean appVisible = !test && MainActivity.isVisible() && screenInteractive && !keyguardLocked;
    long ttl = test ? 8000L : 0L;
    if (test) { callId = "test"; callerId = "test"; }
    if (caller == null) caller = "SUHAS member";
    boolean video = "video".equals(type);

    Uri deepLink = Uri.parse("suhasmessenger://call/" + callerId).buildUpon()
      .appendQueryParameter("type", video ? "video" : "audio")
      .appendQueryParameter("incomingCall", callId).build();
    Intent open = new Intent(this, MainActivity.class);
    if (!test) { open.setAction(Intent.ACTION_VIEW); open.setData(deepLink); }
    open.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_CLEAR_TOP | Intent.FLAG_ACTIVITY_SINGLE_TOP);
    PendingIntent answer = PendingIntent.getActivity(this, 880042, open,
      PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
    Intent stopIntent = new Intent(this, CallRingService.class).setAction(ACTION_STOP);
    PendingIntent dismiss = PendingIntent.getService(this, 880044, stopIntent,
      PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);

    ensureChannel(appVisible);
    String channelId = appVisible ? FOREGROUND_CHANNEL : RING_CHANNEL;
    NotificationCompat.Builder notification = new NotificationCompat.Builder(this, channelId)
      .setSmallIcon(R.mipmap.ic_launcher)
      .setContentTitle(appVisible ? "SUHAS Messenger" : "Incoming Call")
      .setContentText(appVisible ? "Incoming call is open in Messenger" : caller + " is calling you")
      .setCategory(appVisible ? NotificationCompat.CATEGORY_SERVICE : NotificationCompat.CATEGORY_CALL)
      .setPriority(appVisible ? NotificationCompat.PRIORITY_LOW : NotificationCompat.PRIORITY_MAX)
      .setVisibility(NotificationCompat.VISIBILITY_PUBLIC)
      .setOngoing(true).setAutoCancel(false).setOnlyAlertOnce(true);
    if (test) notification.setTimeoutAfter(ttl);
    if (!appVisible) {
      notification.setFullScreenIntent(answer, !test)
        .setContentIntent(answer);
      if (Build.VERSION.SDK_INT >= 31) {
        // Android CallStyle already supplies exactly one Answer and one Decline action.
        // Do not add legacy actions as well, or the notification shows duplicate buttons.
        Person person = new Person.Builder().setName(caller).setImportant(true).build();
        notification.setStyle(NotificationCompat.CallStyle.forIncomingCall(person, dismiss, answer));
      } else {
        // Older Android versions do not provide CallStyle; add the two actions manually.
        notification.addAction(new NotificationCompat.Action.Builder(android.R.drawable.sym_action_call, "Answer", answer).build())
          .addAction(new NotificationCompat.Action.Builder(android.R.drawable.ic_menu_close_clear_cancel, "Decline", dismiss).build());
      }
    }
    Notification n = notification.build();

    try {
      if (Build.VERSION.SDK_INT >= 29)
        startForeground(NOTIFICATION_ID, n, ServiceInfo.FOREGROUND_SERVICE_TYPE_MEDIA_PLAYBACK);
      else startForeground(NOTIFICATION_ID, n);
    } catch (Exception e) {
      try { ((NotificationManager) getSystemService(NOTIFICATION_SERVICE)).notify(NOTIFICATION_ID, n); } catch (Exception ignored) { }
    }

    if (appVisible) {
      try { startActivity(open); }
      catch (Exception e) { android.util.Log.w("SuhasMessenger", "Could not open in-app incoming-call screen", e); }
    }
    if (!test) wakeScreen();
    startRinging();
    if (test) handler.postDelayed(stopper, ttl);
    return START_NOT_STICKY;
  }

  private void wakeScreen() {
    try {
      PowerManager pm = (PowerManager) getSystemService(POWER_SERVICE);
      if (pm == null) return;
      if (wake != null && wake.isHeld()) wake.release();
      wake = pm.newWakeLock(PowerManager.SCREEN_BRIGHT_WAKE_LOCK | PowerManager.ACQUIRE_CAUSES_WAKEUP | PowerManager.ON_AFTER_RELEASE,
        "suhasmessenger:incomingcall");
      wake.acquire();
    } catch (Exception ignored) { }
  }

  private float targetVolume() {
    int v = CallPrefs.volume(this);
    return v < 0 ? 1f : Math.max(0.05f, v / 100f);
  }

  private String cacheSelectedRingtone(Uri uri) {
    try {
      String source = uri == null ? "" : uri.toString();
      String cached = CallPrefs.sp(this).getString("ringtone_file", "");
      String cachedSource = CallPrefs.sp(this).getString("ringtone_file_source", "");
      if (!cached.isEmpty() && source.equals(cachedSource) && new File(cached).isFile() && new File(cached).length() > 0) return cached;
      if (uri == null) return "";
      File target = new File(getFilesDir(), "incoming-call-ringtone");
      File temp = new File(getFilesDir(), "incoming-call-ringtone.tmp");
      try (InputStream in = getContentResolver().openInputStream(uri);
           FileOutputStream out = new FileOutputStream(temp)) {
        if (in == null) return "";
        byte[] buffer = new byte[8192]; int count;
        while ((count = in.read(buffer)) != -1) out.write(buffer, 0, count);
        out.flush();
      }
      if (temp.length() <= 0) return "";
      if (target.exists() && !target.delete()) return "";
      if (!temp.renameTo(target)) return "";
      CallPrefs.sp(this).edit().putString("ringtone_file", target.getAbsolutePath())
        .putString("ringtone_file_source", source).apply();
      return target.getAbsolutePath();
    } catch (Exception e) {
      android.util.Log.w("SuhasMessenger", "Could not cache selected ringtone for background playback", e);
      return "";
    }
  }

  private void startRinging() {
    // The selected ringtone and vibration are mandatory for every incoming call;
    // do not let an older alert-mode preference or the web-app silent toggle mute them.
    startVibration();
    try {
      String saved = CallPrefs.sp(this).getString("ringtone_uri", "");
      Uri defaultUri = RingtoneManager.getDefaultUri(RingtoneManager.TYPE_RINGTONE);
      Uri uri = saved.isEmpty() ? defaultUri : Uri.parse(saved);
      String localPath = cacheSelectedRingtone(uri);
      stopPlayer();
      player = new MediaPlayer();
      AudioAttributes attrs = new AudioAttributes.Builder()
        .setUsage(AudioAttributes.USAGE_NOTIFICATION_RINGTONE)
        .setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION).build();
      player.setAudioAttributes(attrs);
      try {
        if (!localPath.isEmpty()) player.setDataSource(localPath);
        else player.setDataSource(this, uri);
      } catch (Exception selectedError) {
        android.util.Log.w("SuhasMessenger", "Selected ringtone unavailable; using device ringtone", selectedError);
        player.reset();
        player.setAudioAttributes(attrs);
        player.setDataSource(this, defaultUri);
      }
      player.setLooping(true);
      final float target = targetVolume();
      final boolean gradual = CallPrefs.gradual(this);
      final boolean[] defaultFallback = {false};
      player.setOnErrorListener((mp, what, extra) -> {
        if (defaultFallback[0]) {
          android.util.Log.e("SuhasMessenger", "Default ringtone playback failed: " + what + "/" + extra);
          shutdown();
          return true;
        }
        defaultFallback[0] = true;
        try {
          mp.reset();
          mp.setAudioAttributes(attrs);
          mp.setDataSource(this, defaultUri);
          mp.setLooping(true);
          mp.prepareAsync();
        } catch (Exception fallbackError) {
          android.util.Log.e("SuhasMessenger", "Could not start fallback ringtone", fallbackError);
          shutdown();
        }
        return true;
      });
      player.setOnPreparedListener(mp -> {
        float start = gradual ? Math.min(0.1f, target) : target;
        mp.setVolume(start, start);
        mp.start();
        if (gradual) rampVolume(start, target);
      });
      player.prepareAsync();
    } catch (Exception e) {
      android.util.Log.e("SuhasMessenger", "Incoming ringtone failed to initialize", e);
      try {
        stopPlayer();
        player = new MediaPlayer();
        player.setAudioAttributes(new AudioAttributes.Builder().setUsage(AudioAttributes.USAGE_NOTIFICATION_RINGTONE)
          .setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION).build());
        player.setDataSource(this, RingtoneManager.getDefaultUri(RingtoneManager.TYPE_RINGTONE));
        player.setLooping(true);
        player.setOnPreparedListener(mp -> { mp.setVolume(targetVolume(), targetVolume()); mp.start(); });
        player.prepareAsync();
      } catch (Exception fallbackError) {
        android.util.Log.e("SuhasMessenger", "Device fallback ringtone failed", fallbackError);
      }
    }
  }

  private void rampVolume(final float from, final float to) {
    final int steps = 16;
    for (int i = 1; i <= steps; i++) {
      final float v = from + (to - from) * i / steps;
      handler.postDelayed(() -> { try { if (player != null) player.setVolume(v, v); } catch (Exception ignored) { } }, i * 500L);
    }
  }

  private void startVibration() {
    try {
      vibrator = (Vibrator) getSystemService(VIBRATOR_SERVICE);
      if (vibrator == null || !vibrator.hasVibrator()) return;
      long[] pattern = CallPrefs.pattern(CallPrefs.vibPattern(this));
      AudioAttributes attrs = new AudioAttributes.Builder().setUsage(AudioAttributes.USAGE_NOTIFICATION_RINGTONE)
        .setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION).build();
      if (Build.VERSION.SDK_INT >= 26) {
        VibrationEffect fx;
        if (vibrator.hasAmplitudeControl()) {
          int amp = Math.max(1, Math.min(255, CallPrefs.vibStrength(this) * 255 / 100));
          int[] amps = new int[pattern.length];
          for (int i = 0; i < pattern.length; i++) amps[i] = (i % 2 == 1) ? amp : 0;
          fx = VibrationEffect.createWaveform(pattern, amps, 0);
        } else fx = VibrationEffect.createWaveform(pattern, 0);
        vibrator.vibrate(fx, attrs);
      } else vibrator.vibrate(pattern, 0);
    } catch (Exception ignored) { }
  }

  private void stopPlayer() {
    try { if (player != null) { player.stop(); player.release(); } } catch (Exception ignored) { }
    player = null;
  }

  private void shutdown() {
    handler.removeCallbacksAndMessages(null);
    stopPlayer();
    try { if (vibrator != null) vibrator.cancel(); } catch (Exception ignored) { }
    try { if (wake != null && wake.isHeld()) wake.release(); } catch (Exception ignored) { }
    try { stopForeground(true); } catch (Exception ignored) { }
    try { ((NotificationManager) getSystemService(NOTIFICATION_SERVICE)).cancel(NOTIFICATION_ID); } catch (Exception ignored) { }
    stopSelf();
  }

  @Override public void onDestroy() {
    handler.removeCallbacksAndMessages(null);
    stopPlayer();
    try { if (vibrator != null) vibrator.cancel(); } catch (Exception ignored) { }
    try { if (wake != null && wake.isHeld()) wake.release(); } catch (Exception ignored) { }
    super.onDestroy();
  }

  private void ensureChannel(boolean appVisible) {
    if (Build.VERSION.SDK_INT < 26) return;
    NotificationManager nm = getSystemService(NotificationManager.class);
    if (nm == null) return;
    if (appVisible) {
      // A low-importance channel prevents a duplicate heads-up popup while the
      // full incoming-call screen is already displayed inside Messenger.
      NotificationChannel active = new NotificationChannel(
        FOREGROUND_CHANNEL, "Active call screen", NotificationManager.IMPORTANCE_LOW);
      active.setDescription("Quiet service status while the incoming call is shown in SUHAS Messenger");
      active.setLockscreenVisibility(Notification.VISIBILITY_PRIVATE);
      active.setSound(null, null);
      active.enableVibration(false);
      active.setShowBadge(false);
      nm.createNotificationChannel(active);
      return;
    }
    NotificationChannel ch = new NotificationChannel(RING_CHANNEL, "Incoming calls (ringing)", NotificationManager.IMPORTANCE_HIGH);
    ch.setDescription("Rings and vibrates for incoming Suhas Messenger calls");
    ch.setLockscreenVisibility(Notification.VISIBILITY_PUBLIC);
    ch.setSound(null, null);       // The service plays the selected looping ringtone.
    ch.enableVibration(true);
    ch.setVibrationPattern(new long[]{0, 500, 250, 500, 250, 700});
    ch.setBypassDnd(true);
    nm.createNotificationChannel(ch);
  }
}
