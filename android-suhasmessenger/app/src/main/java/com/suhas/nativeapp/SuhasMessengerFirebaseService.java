package com.suhas.nativeapp;

import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.Intent;
import android.os.Build;
import androidx.core.app.NotificationCompat;
import androidx.core.app.NotificationManagerCompat;
import com.google.firebase.messaging.FirebaseMessagingService;
import com.google.firebase.messaging.RemoteMessage;
import java.util.Map;

public class SuhasMessengerFirebaseService extends FirebaseMessagingService {
  private static final String CHANNEL_ID = "suhas_messenger_messages";

  @Override public void onNewToken(String token) {
    super.onNewToken(token);
    // Keep the token locally until the authenticated Supabase registration endpoint is deployed.
    getSharedPreferences("suhas_fcm", MODE_PRIVATE).edit().putString("pending_token", token).apply();
  }

  @Override public void onMessageReceived(RemoteMessage message) {
    super.onMessageReceived(message);
    Map<String,String> data = message.getData();
    String title = message.getNotification()!=null && message.getNotification().getTitle()!=null
      ? message.getNotification().getTitle() : data.getOrDefault("title", "Suhas Messenger");
    String body = message.getNotification()!=null && message.getNotification().getBody()!=null
      ? message.getNotification().getBody() : data.getOrDefault("body", "You have a new message");
    ensureChannel();
    Intent launch = new Intent(this, MainActivity.class);
    launch.addFlags(Intent.FLAG_ACTIVITY_CLEAR_TOP | Intent.FLAG_ACTIVITY_SINGLE_TOP);
    String peer = data.get("peer_id");
    if (peer != null) launch.putExtra("peer_id", peer);
    PendingIntent pending = PendingIntent.getActivity(this, (int)System.currentTimeMillis(), launch,
      PendingIntent.FLAG_UPDATE_CURRENT | (Build.VERSION.SDK_INT >= 23 ? PendingIntent.FLAG_IMMUTABLE : 0));
    NotificationCompat.Builder notification = new NotificationCompat.Builder(this, CHANNEL_ID)
      .setSmallIcon(com.suhas.nativeapp.R.mipmap.ic_launcher)
      .setContentTitle(title).setContentText(body).setStyle(new NotificationCompat.BigTextStyle().bigText(body))
      .setPriority(NotificationCompat.PRIORITY_HIGH).setAutoCancel(true).setContentIntent(pending);
    try { NotificationManagerCompat.from(this).notify((int)(System.currentTimeMillis() & 0x7fffffff), notification.build()); }
    catch (SecurityException ignored) { }
  }

  private void ensureChannel() {
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
      NotificationChannel channel = new NotificationChannel(CHANNEL_ID, "Messages", NotificationManager.IMPORTANCE_HIGH);
      channel.setDescription("Incoming Suhas Messenger messages and call alerts");
      NotificationManager manager = getSystemService(NotificationManager.class);
      if (manager != null) manager.createNotificationChannel(channel);
    }
  }
}
