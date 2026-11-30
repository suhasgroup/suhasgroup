package com.suhas.messenger.app;

import android.app.NotificationChannel;
import android.media.AudioAttributes;
import android.media.MediaPlayer;
import android.media.Ringtone;
import android.media.RingtoneManager;
import android.os.Handler;
import android.os.Looper;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.Context;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.net.Uri;
import android.os.Build;
import android.Manifest;

import androidx.core.app.NotificationCompat;
import androidx.core.app.NotificationManagerCompat;
import androidx.core.app.Person;
import androidx.core.content.pm.ShortcutInfoCompat;
import androidx.core.content.pm.ShortcutManagerCompat;
import androidx.core.graphics.drawable.IconCompat;

import com.google.firebase.messaging.FirebaseMessagingService;
import com.google.firebase.messaging.RemoteMessage;

import java.util.Map;
import java.io.File;

public class SuhasFirebaseMessagingService extends FirebaseMessagingService {
    private static final String CHANNEL_MESSAGES = "suhas_messages";
    private static final String HOME = "https://suhasgroup.pages.dev/messenger.html";
    private static final int ID_CALL = 82001;
    private static MediaPlayer activeCallPlayer;
    private static Ringtone activeSystemRingtone;
    private static final Handler RING_HANDLER = new Handler(Looper.getMainLooper());
    private static Runnable stopRingtoneTask;

    public static synchronized void stopCallRingtone() {
        if (stopRingtoneTask != null) RING_HANDLER.removeCallbacks(stopRingtoneTask);
        stopRingtoneTask = null;
        if (activeCallPlayer != null) {
            try { if (activeCallPlayer.isPlaying()) activeCallPlayer.stop(); } catch (Exception ignored) { }
            try { activeCallPlayer.release(); } catch (Exception ignored) { }
            activeCallPlayer = null;
        }
        if (activeSystemRingtone != null) {
            try { activeSystemRingtone.stop(); } catch (Exception ignored) { }
            activeSystemRingtone = null;
        }
    }

    private static synchronized void startCallRingtone(Context context, int ringtoneId, String callerId) {
        stopCallRingtone();
        String deviceUri = RingtoneCatalog.getDeviceRingtoneUriForCaller(context, callerId);
        if (deviceUri != null) {
            try {
                Ringtone ringtone = RingtoneManager.getRingtone(context, Uri.parse(deviceUri));
                if (ringtone != null) {
                    ringtone.setAudioAttributes(new AudioAttributes.Builder()
                            .setUsage(AudioAttributes.USAGE_NOTIFICATION_RINGTONE)
                            .setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION)
                            .build());
                    if (Build.VERSION.SDK_INT >= 28) ringtone.setLooping(true);
                    ringtone.play();
                    activeSystemRingtone = ringtone;
                    stopRingtoneTask = SuhasFirebaseMessagingService::stopCallRingtone;
                    RING_HANDLER.postDelayed(stopRingtoneTask, 45000L);
                    return;
                }
            } catch (Exception ignored) { }
        }
        try {
            File audio = RingtoneCatalog.audioFile(context, ringtoneId);
            MediaPlayer player = new MediaPlayer();
            player.setAudioAttributes(new AudioAttributes.Builder()
                    .setUsage(AudioAttributes.USAGE_NOTIFICATION_RINGTONE)
                    .setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION)
                    .build());
            player.setDataSource(audio.getAbsolutePath());
            player.setLooping(true);
            player.prepare();
            player.start();
            activeCallPlayer = player;
            stopRingtoneTask = SuhasFirebaseMessagingService::stopCallRingtone;
            RING_HANDLER.postDelayed(stopRingtoneTask, 45000L);
        } catch (Exception ignored) {
            stopCallRingtone();
        }
    }

    @Override
    public void onNewToken(String token) {
        // Keep the current FCM token locally until the authenticated SUHAS account
        // can register it with the server. Never log or expose the token.
        getSharedPreferences("suhas_push", MODE_PRIVATE).edit()
                .putString("fcm_token", token).apply();
    }

    @Override
    public void onMessageReceived(RemoteMessage message) {
        Map<String, String> data = message.getData();
        String type = data.get("type");
        if ("incoming_call".equals(type)) {
            showIncomingCall(data);
        } else {
            showMessage(data, message.getNotification() == null ? null : message.getNotification().getTitle(),
                    message.getNotification() == null ? null : message.getNotification().getBody());
        }
    }

    private void ensureChannels() {
        if (Build.VERSION.SDK_INT < 26) return;
        NotificationManager manager = getSystemService(NotificationManager.class);
        NotificationChannel messages = new NotificationChannel(CHANNEL_MESSAGES,
                "Messages", NotificationManager.IMPORTANCE_HIGH);
        messages.setDescription("New SUHAS Messenger messages");
        if (Build.VERSION.SDK_INT >= 29) messages.setAllowBubbles(true);
        manager.createNotificationChannel(messages);
    }

    private String ensureCallChannel(String callerId, String callerName, int ringtoneId) {
        if (Build.VERSION.SDK_INT < 26) return "suhas_calls";
        String identity = (callerId == null || callerId.trim().isEmpty()) ? "default" : callerId;
        String channelId = "suhas_calls_" + Integer.toHexString(identity.hashCode()) + "_" + ringtoneId;
        NotificationManager manager = getSystemService(NotificationManager.class);
        if (manager.getNotificationChannel(channelId) == null) {
            String label = callerName == null || callerName.trim().isEmpty() ? "Incoming calls" : "Calls from " + callerName;
            if (label.length() > 80) label = label.substring(0, 80);
            NotificationChannel channel = new NotificationChannel(channelId, label, NotificationManager.IMPORTANCE_HIGH);
            channel.setDescription("Incoming SUHAS audio and video calls");
            channel.setLockscreenVisibility(android.app.Notification.VISIBILITY_PUBLIC);
            channel.setSound(null, null);
            channel.enableVibration(true);
            channel.setVibrationPattern(new long[]{0, 450, 250, 450});
            manager.createNotificationChannel(channel);
        }
        return channelId;
    }

    private boolean notificationsAllowed() {
        return Build.VERSION.SDK_INT < 33 ||
                checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS) == PackageManager.PERMISSION_GRANTED;
    }

    private String trustedUrl(String value) {
        try {
            Uri uri = Uri.parse(value);
            if ("https".equalsIgnoreCase(uri.getScheme()) &&
                    ("suhasgroup.pages.dev".equalsIgnoreCase(uri.getHost()) ||
                     "suhasmax.pages.dev".equalsIgnoreCase(uri.getHost()))) return value;
        } catch (Exception ignored) { }
        return HOME;
    }

    private PendingIntent openApp(String url, int requestCode, boolean isCall) {
        Intent intent = new Intent(this, MainActivity.class);
        intent.putExtra("suhas_target_url", trustedUrl(url));
        intent.putExtra("suhas_is_call", isCall);
        intent.addFlags(Intent.FLAG_ACTIVITY_CLEAR_TOP | Intent.FLAG_ACTIVITY_SINGLE_TOP);
        return PendingIntent.getActivity(this, requestCode, intent,
                PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
    }

    private void showMessage(Map<String, String> data, String title, String body) {
        if (!notificationsAllowed()) return;
        ensureChannels();
        String conversationId = data.get("conversation_id");
        if (conversationId == null || conversationId.trim().isEmpty()) return;
        String personName = data.get("sender_name");
        if (personName == null || personName.trim().isEmpty()) personName = title == null ? "New message" : title;
        if (body == null || body.trim().isEmpty()) body = data.get("body");
        if (body == null || body.trim().isEmpty()) body = "You have a new message";
        String url = trustedUrl(data.get("chat_url"));
        String shortcutId = "suhas-chat-" + conversationId.replaceAll("[^A-Za-z0-9_-]", "_");
        PendingIntent bubbleIntent = openApp(url, conversationId.hashCode(), false);

        if (Build.VERSION.SDK_INT >= 30) {
            ShortcutInfoCompat shortcut = new ShortcutInfoCompat.Builder(this, shortcutId)
                    .setShortLabel(personName.length() > 40 ? personName.substring(0, 40) : personName)
                    .setLongLived(true)
                    .setIntent(new Intent(this, MainActivity.class)
                            .putExtra("suhas_target_url", url)
                            .setAction(Intent.ACTION_VIEW)
                            .addFlags(Intent.FLAG_ACTIVITY_CLEAR_TOP | Intent.FLAG_ACTIVITY_SINGLE_TOP))
                    .setIcon(IconCompat.createWithResource(this, R.drawable.ic_launcher_logo))
                    .build();
            ShortcutManagerCompat.pushDynamicShortcut(this, shortcut);
        }

        Person person = new Person.Builder().setName(personName).build();
        NotificationCompat.Builder builder = new NotificationCompat.Builder(this, CHANNEL_MESSAGES)
                .setSmallIcon(R.drawable.ic_launcher_logo)
                .setContentTitle(personName)
                .setContentText(body)
                .setCategory(NotificationCompat.CATEGORY_MESSAGE)
                .setPriority(NotificationCompat.PRIORITY_HIGH)
                .setAutoCancel(true)
                .setContentIntent(bubbleIntent)
                .setShortcutId(shortcutId)
                .setStyle(new NotificationCompat.MessagingStyle(
                        new Person.Builder().setName("You").build())
                        .addMessage(body, System.currentTimeMillis(), person));
        if (Build.VERSION.SDK_INT >= 30 && RingtoneCatalog.areBubblesEnabled(this)) {
            builder.setBubbleMetadata(new NotificationCompat.BubbleMetadata.Builder(shortcutId)
                    .setDesiredHeight(640).build());
        }
        NotificationManagerCompat.from(this).notify(conversationId.hashCode(), builder.build());
    }

    private void showIncomingCall(Map<String, String> data) {
        if (!notificationsAllowed()) return;
        ensureChannels();
        String caller = data.get("caller_name");
        if (caller == null || caller.trim().isEmpty()) caller = "SUHAS Messenger call";
        String callerId = data.get("caller_id");
        int ringtoneId = RingtoneCatalog.getForCaller(this, callerId);
        if (RingtoneCatalog.isRingtoneEnabled(this)) startCallRingtone(this, ringtoneId, callerId);
        String callChannel = ensureCallChannel(callerId, caller, ringtoneId);
        String callUrl = trustedUrl(data.get("call_url"));
        PendingIntent answer = openApp(callUrl, ID_CALL + 1, true);
        String declineUrl = HOME + "?declineCall=" + Uri.encode(data.get("call_id") == null ? "" : data.get("call_id"));
        PendingIntent decline = openApp(declineUrl, ID_CALL + 2, false);
        PendingIntent fullScreen = openApp(callUrl, ID_CALL + 3, true);
        Person person = new Person.Builder().setName(caller).setImportant(true).build();
        NotificationCompat.Builder builder = new NotificationCompat.Builder(this, callChannel)
                .setSmallIcon(R.drawable.ic_launcher_logo)
                .setContentTitle(caller)
                .setContentText("Incoming " + ("video".equals(data.get("call_type")) ? "video" : "audio") + " call")
                .setCategory(NotificationCompat.CATEGORY_CALL)
                .setPriority(NotificationCompat.PRIORITY_MAX)
                .setOngoing(true)
                .setAutoCancel(false)
                .setFullScreenIntent(fullScreen, true)
                .setContentIntent(answer)
                .setStyle(NotificationCompat.CallStyle.forIncomingCall(person, decline, answer));
        if (Build.VERSION.SDK_INT < 26) builder.setVibrate(new long[]{0, 450, 250, 450});
        NotificationManagerCompat.from(this).notify(ID_CALL, builder.build());
    }
}
