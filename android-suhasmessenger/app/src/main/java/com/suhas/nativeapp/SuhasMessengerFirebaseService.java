package com.suhas.nativeapp;

import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.Intent;
import android.media.AudioAttributes;
import android.media.RingtoneManager;
import android.net.Uri;
import android.os.Build;
import androidx.core.app.NotificationCompat;
import androidx.core.app.NotificationManagerCompat;
import androidx.security.crypto.EncryptedSharedPreferences;
import androidx.security.crypto.MasterKey;
import com.google.firebase.messaging.FirebaseMessagingService;
import com.google.firebase.messaging.RemoteMessage;
import org.json.JSONArray;
import org.json.JSONObject;
import java.io.*;
import java.net.*;
import java.nio.charset.StandardCharsets;
import java.text.SimpleDateFormat;
import java.util.Locale;
import java.util.Map;

public class SuhasMessengerFirebaseService extends FirebaseMessagingService {
  private static final String MESSAGE_CHANNEL = "suhas_messenger_messages";
  private static final String CALL_CHANNEL_PREFIX = "suhas_messenger_calls";
  private static final int CALL_NOTIFICATION_ID = 880041;

  @Override public void onNewToken(String token) {
    super.onNewToken(token);
    getSharedPreferences("suhas_fcm", MODE_PRIVATE).edit().putString("pending_token", token).apply();
  }

  @Override public void onMessageReceived(RemoteMessage message) {
    super.onMessageReceived(message);
    Map<String,String> data = message.getData();
    if ("incoming_call".equals(data.get("type"))) {
      handleIncomingCall(data);
      return;
    }
    String title = message.getNotification()!=null && message.getNotification().getTitle()!=null
      ? message.getNotification().getTitle() : data.getOrDefault("title", "Suhas Messenger");
    String body = message.getNotification()!=null && message.getNotification().getBody()!=null
      ? message.getNotification().getBody() : data.getOrDefault("body", "You have a new message");
    ensureMessageChannel();
    Intent launch = new Intent(this, MainActivity.class);
    launch.addFlags(Intent.FLAG_ACTIVITY_CLEAR_TOP | Intent.FLAG_ACTIVITY_SINGLE_TOP);
    String peer = data.get("peer_id");
    if (peer != null) launch.putExtra("peer_id", peer);
    PendingIntent pending = PendingIntent.getActivity(this, (int)System.currentTimeMillis(), launch,
      PendingIntent.FLAG_UPDATE_CURRENT | (Build.VERSION.SDK_INT >= 23 ? PendingIntent.FLAG_IMMUTABLE : 0));
    NotificationCompat.Builder notification = new NotificationCompat.Builder(this, messageChannelId())
      .setSmallIcon(com.suhas.nativeapp.R.mipmap.ic_launcher)
      .setContentTitle(title).setContentText(body).setStyle(new NotificationCompat.BigTextStyle().bigText(body))
      .setPriority(NotificationCompat.PRIORITY_HIGH).setAutoCancel(true).setContentIntent(pending);
    try { NotificationManagerCompat.from(this).notify((int)(System.currentTimeMillis() & 0x7fffffff), notification.build()); }
    catch (SecurityException ignored) { }
  }

  private void handleIncomingCall(Map<String,String> data) {
    String callId=data.get("call_id"), callerId=data.get("caller_id");
    if (!isUuid(callId) || !isUuid(callerId)) return;
    String type="video".equals(data.get("call_type"))?"video":"audio";
    String caller=data.getOrDefault("caller_name","SUHAS member");
    long expires=parseExpiry(data.get("expires_at"));
    if (expires<=0) return;
    JSONObject invite=fetchInvite(callId);
    if (invite!=null) {
      String status=invite.optString("status","");
      if ("no_session".equals(status)) return;
      expires=parseExpiry(invite.optString("expires_at",data.get("expires_at")));
      if (!"ringing".equals(status) && !"expired".equals(status)) return;
      if ("expired".equals(status)) expires=0;
    }
    if (expires<=System.currentTimeMillis()) {
      showMissedCall(caller,type,callerId);
      return;
    }
    Intent ring=new Intent(this,CallRingService.class).setAction(CallRingService.ACTION_START)
      .putExtra("call_id",callId).putExtra("caller_id",callerId).putExtra("caller_name",caller)
      .putExtra("call_type",type).putExtra("ttl_ms",expires-System.currentTimeMillis());
    try {
      if(Build.VERSION.SDK_INT>=26)startForegroundService(ring); else startService(ring);
    } catch(Exception e) {
      android.util.Log.w("SuhasMessenger","ring service failed, using notification",e);
      postFallbackCallNotification(callId,callerId,caller,type,expires);
    }
  }

  private void postFallbackCallNotification(String callId,String callerId,String caller,String type,long expires) {
    String callChannel=ensureCallChannel();
    Uri deepLink=Uri.parse("suhasmessenger://call/"+callerId)
      .buildUpon().appendQueryParameter("type",type)
      .appendQueryParameter("incomingCall",callId).build();
    Intent open=new Intent(this,MainActivity.class);
    open.setAction(Intent.ACTION_VIEW);
    open.setData(deepLink);
    open.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK|Intent.FLAG_ACTIVITY_CLEAR_TOP|Intent.FLAG_ACTIVITY_SINGLE_TOP);
    PendingIntent answer=PendingIntent.getActivity(this,880042,open,
      PendingIntent.FLAG_UPDATE_CURRENT|PendingIntent.FLAG_IMMUTABLE);
    NotificationCompat.Builder b=new NotificationCompat.Builder(this,callChannel)
      .setSmallIcon(com.suhas.nativeapp.R.mipmap.ic_launcher)
      .setContentTitle(type.equals("video")?"Incoming video call":"Incoming audio call")
      .setContentText(caller+" is calling you")
      .setCategory(NotificationCompat.CATEGORY_CALL)
      .setPriority(NotificationCompat.PRIORITY_MAX)
      .setVisibility(NotificationCompat.VISIBILITY_PUBLIC)
      .setFullScreenIntent(answer,true)
      .setContentIntent(answer)
      .setOngoing(true).setAutoCancel(false)
      .setTimeoutAfter(Math.max(1000,expires-System.currentTimeMillis()))
      .addAction(new NotificationCompat.Action.Builder(
        android.R.drawable.sym_action_call,"Answer",answer).build());
    try { NotificationManagerCompat.from(this).notify(CALL_NOTIFICATION_ID,b.build()); }
    catch (SecurityException ignored) { }
  }

  private void showMissedCall(String caller,String type,String callerId) {
    ensureMessageChannel();
    Intent open=new Intent(this,MainActivity.class);
    open.setAction(Intent.ACTION_VIEW);
    open.setData(Uri.parse("https://suhasgroup.pages.dev/messenger-native.html"));
    open.addFlags(Intent.FLAG_ACTIVITY_CLEAR_TOP|Intent.FLAG_ACTIVITY_SINGLE_TOP);
    PendingIntent pending=PendingIntent.getActivity(this,880043,open,
      PendingIntent.FLAG_UPDATE_CURRENT|PendingIntent.FLAG_IMMUTABLE);
    NotificationCompat.Builder b=new NotificationCompat.Builder(this,messageChannelId())
      .setSmallIcon(com.suhas.nativeapp.R.mipmap.ic_launcher)
      .setContentTitle("Missed "+type+" call")
      .setContentText("You missed a call from "+caller)
      .setCategory(NotificationCompat.CATEGORY_MISSED_CALL)
      .setPriority(NotificationCompat.PRIORITY_HIGH)
      .setAutoCancel(true).setContentIntent(pending);
    try { NotificationManagerCompat.from(this).notify((int)(System.currentTimeMillis()&0x7fffffff),b.build()); }
    catch (SecurityException ignored) { }
  }

  private JSONObject fetchInvite(String callId) {
    try {
      MasterKey key=new MasterKey.Builder(this).setKeyScheme(MasterKey.KeyScheme.AES256_GCM).build();
      android.content.SharedPreferences prefs=EncryptedSharedPreferences.create(this,"suhas_native_session",key,
        EncryptedSharedPreferences.PrefKeyEncryptionScheme.AES256_SIV,
        EncryptedSharedPreferences.PrefValueEncryptionScheme.AES256_GCM);
      String access=prefs.getString("access_token",""),refresh=prefs.getString("refresh_token","");
      if(access.isEmpty())return new JSONObject().put("status","no_session");
      JSONObject result=requestInvite(callId,access);
      if(result==null && !refresh.isEmpty()) {
        JSONObject refreshed=refreshSession(refresh);
        if(refreshed!=null) {
          access=refreshed.optString("access_token","");
          String next=refreshed.optString("refresh_token",refresh);
          if(!access.isEmpty()) {
            prefs.edit().putString("access_token",access).putString("refresh_token",next).apply();
            result=requestInvite(callId,access);
          }
        }
      }
      return result;
    } catch(Exception e) { android.util.Log.w("SuhasMessenger","Could not validate incoming call state",e); return null; }
  }

  private JSONObject requestInvite(String callId,String access) {
    HttpURLConnection c=null;
    try {
      String url=BuildConfig.SUPABASE_URL+"/rest/v1/suhas_call_invites?select=status,expires_at&call_id=eq."+URLEncoder.encode(callId,"UTF-8");
      c=(HttpURLConnection)new URL(url).openConnection();c.setRequestMethod("GET");c.setConnectTimeout(5000);c.setReadTimeout(5000);
      c.setRequestProperty("apikey",BuildConfig.SUPABASE_PUBLISHABLE_KEY);c.setRequestProperty("Authorization","Bearer "+access);
      int code=c.getResponseCode();if(code<200||code>=300)return null;
      String raw=readAll(c.getInputStream());JSONArray rows=new JSONArray(raw);
      return rows.length()>0?rows.getJSONObject(0):null;
    } catch(Exception e){return null;} finally {if(c!=null)c.disconnect();}
  }

  private JSONObject refreshSession(String refresh) {
    HttpURLConnection c=null;
    try {
      c=(HttpURLConnection)new URL(BuildConfig.SUPABASE_URL+"/auth/v1/token?grant_type=refresh_token").openConnection();
      c.setRequestMethod("POST");c.setConnectTimeout(5000);c.setReadTimeout(5000);c.setDoOutput(true);
      c.setRequestProperty("Content-Type","application/json");c.setRequestProperty("apikey",BuildConfig.SUPABASE_PUBLISHABLE_KEY);
      byte[] body=new JSONObject().put("refresh_token",refresh).toString().getBytes(StandardCharsets.UTF_8);
      try(OutputStream out=c.getOutputStream()){out.write(body);}
      int code=c.getResponseCode();if(code<200||code>=300)return null;
      return new JSONObject(readAll(c.getInputStream()));
    } catch(Exception e){return null;} finally {if(c!=null)c.disconnect();}
  }

  private String readAll(InputStream in)throws IOException {
    try(InputStream input=in;ByteArrayOutputStream out=new ByteArrayOutputStream()){
      byte[] buf=new byte[4096];int n;while((n=input.read(buf))!=-1)out.write(buf,0,n);
      return new String(out.toByteArray(),StandardCharsets.UTF_8);
    }
  }
  private boolean isUuid(String value){return value!=null&&value.matches("(?i)[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}");}
  private long parseExpiry(String value){try{String normalized=value.replaceAll("\\.\\d+(?=[+-]\\d{2}:?\\d{2}$|Z$)","");SimpleDateFormat f=new SimpleDateFormat("yyyy-MM-dd'T'HH:mm:ssXXX",Locale.US);return f.parse(normalized).getTime();}catch(Exception e){return 0;}}

  private String messageChannelId() {
    return MESSAGE_CHANNEL+"_"+(CallPrefs.msgSound(this)?"s":"x")+(CallPrefs.msgVibrate(this)?"v":"x");
  }
  private String ensureMessageChannel() {
    String id=messageChannelId();
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
      NotificationChannel channel=new NotificationChannel(id,"Messages",NotificationManager.IMPORTANCE_HIGH);
      channel.setDescription("Suhas Messenger messages and missed-call alerts");
      if(!CallPrefs.msgSound(this))channel.setSound(null,null);
      channel.enableVibration(CallPrefs.msgVibrate(this));
      NotificationManager manager=getSystemService(NotificationManager.class);
      if(manager!=null)manager.createNotificationChannel(channel);
    }
    return id;
  }
  private String ensureCallChannel() {
    String saved=getSharedPreferences("suhas_call_settings",MODE_PRIVATE).getString("ringtone_uri","");
    Uri ringtone=saved.isEmpty()?RingtoneManager.getDefaultUri(RingtoneManager.TYPE_RINGTONE):Uri.parse(saved);
    String id=CALL_CHANNEL_PREFIX+"_"+Integer.toHexString((saved.isEmpty()?"device-default":saved).hashCode());
    if(Build.VERSION.SDK_INT>=Build.VERSION_CODES.O){
      NotificationChannel ch=new NotificationChannel(id,"Incoming calls",NotificationManager.IMPORTANCE_HIGH);
      ch.setDescription("Incoming calls with your selected caller ringtone");ch.setLockscreenVisibility(android.app.Notification.VISIBILITY_PUBLIC);
      ch.enableVibration(true);ch.setVibrationPattern(new long[]{0,700,500,700,500,1000});
      ch.setSound(ringtone,new AudioAttributes.Builder().setUsage(AudioAttributes.USAGE_NOTIFICATION_RINGTONE)
        .setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION).build());
      NotificationManager nm=getSystemService(NotificationManager.class);if(nm!=null)nm.createNotificationChannel(ch);
    }
    return id;
  }
}
