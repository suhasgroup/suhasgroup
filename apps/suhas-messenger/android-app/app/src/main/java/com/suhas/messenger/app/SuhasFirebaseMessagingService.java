package com.suhas.messenger.app;

import android.app.NotificationChannel;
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

public class SuhasFirebaseMessagingService extends FirebaseMessagingService {
    private static final String CHANNEL_MESSAGES = "suhas_messages";
    private static final String CHANNEL_CALLS = "suhas_calls";
    private static final String HOME = "https://suhasgroup.pages.dev/messenger.html";
    private static final int ID_CALL = 82001;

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
        NotificationChannel calls = new NotificationChannel(CHANNEL_CALLS,
                "Incoming calls", NotificationManager.IMPORTANCE_HIGH);
        calls.setDescription("Incoming SUHAS audio and video calls");
        calls.setLockscreenVisibility(android.app.Notification.VISIBILITY_PUBLIC);
        calls.enableVibration(true);
        manager.createNotificationChannel(messages);
        manager.createNotificationChannel(calls);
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
        if (Build.VERSION.SDK_INT >= 30) {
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
        String callUrl = trustedUrl(data.get("call_url"));
        PendingIntent answer = openApp(callUrl, ID_CALL + 1, true);
        Intent declineIntent = new Intent(this, CallActionReceiver.class)
                .setAction(CallActionReceiver.ACTION_DECLINE);
        PendingIntent decline = PendingIntent.getBroadcast(this, ID_CALL + 2, declineIntent,
                PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
        PendingIntent fullScreen = openApp(callUrl, ID_CALL + 3, true);
        Person person = new Person.Builder().setName(caller).setImportant(true).build();
        NotificationCompat.Builder builder = new NotificationCompat.Builder(this, CHANNEL_CALLS)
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
        NotificationManagerCompat.from(this).notify(ID_CALL, builder.build());
    }
}
