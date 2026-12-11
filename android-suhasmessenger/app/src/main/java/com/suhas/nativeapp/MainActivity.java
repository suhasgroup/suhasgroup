package com.suhas.nativeapp;

import android.app.*;
import android.os.*;
import android.graphics.Color;
import android.graphics.Typeface;
import android.graphics.drawable.GradientDrawable;
import android.view.*;
import android.widget.*;
import androidx.swiperefreshlayout.widget.SwipeRefreshLayout;
import androidx.security.crypto.EncryptedSharedPreferences;
import androidx.security.crypto.MasterKey;
import org.json.JSONObject;
import java.io.*;
import java.net.*;
import java.nio.charset.StandardCharsets;
import java.util.concurrent.*;
import java.util.ArrayList;
import android.Manifest;
import android.content.Intent;
import android.content.ActivityNotFoundException;
import android.webkit.*;
import android.net.http.SslError;
import android.content.pm.PackageManager;
import android.content.ClipData;
import android.net.Uri;
import android.media.AudioManager;
import android.media.ToneGenerator;
import android.media.MediaPlayer;
import android.media.RingtoneManager;
import android.database.Cursor;
import com.google.firebase.messaging.FirebaseMessaging;

public class MainActivity extends Activity {
  private static final String BLUE="#0B2E68", YELLOW="#FFD629", BG="#F3F5F8";
  private static volatile boolean messengerVisible = false;
  public static boolean isVisible(){ return messengerVisible; }
  private static final ExecutorService IO=Executors.newSingleThreadExecutor();
  private android.content.SharedPreferences session;
  private LinearLayout root, body, nav;
  private String token="", refresh="", email="", page="Home";
  private boolean busy=false;
  private WebView messengerWebView;
  private SwipeRefreshLayout messengerSwipeRefresh;
  private PermissionRequest pendingWebPermission;
  private ValueCallback<Uri[]> fileChooserCallback;
  private static final int MEDIA_PERMISSION_REQUEST=701;
  private static final int FILE_CHOOSER_REQUEST=702;
  private static final int CALLER_RINGTONE_FILE_REQUEST=703;
  private AudioManager messengerAudioManager;
  private int previousMessengerAudioMode=AudioManager.MODE_NORMAL;
  private boolean messengerCallAudioModeActive=false;
  private MediaPlayer callerRingtonePreview;
  private ToneGenerator messengerRingbackTone;
  private static final String MESSENGER_NATIVE_URL="https://suhasgroup.pages.dev/messenger-native.html";
  private String pendingPeer="",pendingCallType="",pendingIncomingCallId="",pendingPeerEmail="";
  private static final String TRUSTED_HOST="suhasgroup.pages.dev";
  private boolean isMessenger(){return "messenger".equals(BuildConfig.APP_KIND);}
  private String appName(){return BuildConfig.APP_NAME;}

  @Override public void onCreate(Bundle b){
    super.onCreate(b);
    getWindow().setStatusBarColor(Color.parseColor(BLUE));
    getWindow().setNavigationBarColor(Color.WHITE);
    getWindow().getDecorView().setSystemUiVisibility(View.SYSTEM_UI_FLAG_LIGHT_NAVIGATION_BAR);
    UpdateNotifier.start(this,isMessenger()?"suhasmessenger-latest":"suhasnet-latest",appName());
    requestStartupPermissions();
    requestUpdateNotifications();
    refreshNativeFcmToken();
    try{
      MasterKey key=new MasterKey.Builder(this).setKeyScheme(MasterKey.KeyScheme.AES256_GCM).build();
      session=EncryptedSharedPreferences.create(this,"suhas_native_session",key,
        EncryptedSharedPreferences.PrefKeyEncryptionScheme.AES256_SIV,
        EncryptedSharedPreferences.PrefValueEncryptionScheme.AES256_GCM);
    }catch(Exception e){
      new AlertDialog.Builder(this).setTitle("Secure storage unavailable")
        .setMessage("SUHAS cannot safely open the saved account on this device. No unencrypted token storage was created.")
        .setPositiveButton("Close",(d,w)->finish()).show();
      return;
    }
    readCallIntent(getIntent());
    token=session.getString("access_token",""); refresh=session.getString("refresh_token",""); email=session.getString("email","");
    if(token.isEmpty()||refresh.isEmpty()) login(); else renewSession();
  }

  @Override protected void onResume(){
    super.onResume();
    if(isMessenger()) messengerVisible = true;
  }

  @Override protected void onPause(){
    if(isMessenger()) messengerVisible = false;
    super.onPause();
  }

  private synchronized void startMessengerRingbackTone(){
    if(!isMessenger())return;
    stopMessengerRingbackTone();
    try{
      messengerRingbackTone=new ToneGenerator(AudioManager.STREAM_VOICE_CALL,85);
      messengerRingbackTone.startTone(ToneGenerator.TONE_SUP_RINGTONE);
    }catch(Exception e){
      android.util.Log.w("SuhasMessenger","Could not start standard ringback tone",e);
      stopMessengerRingbackTone();
    }
  }
  private synchronized void stopMessengerRingbackTone(){
    try{if(messengerRingbackTone!=null){messengerRingbackTone.stopTone();messengerRingbackTone.release();}}catch(Exception ignored){}
    messengerRingbackTone=null;
  }

  private synchronized void setMessengerCallAudioMode(boolean active){
    if(!isMessenger())return;
    if(messengerAudioManager==null)messengerAudioManager=(AudioManager)getSystemService(AUDIO_SERVICE);
    if(messengerAudioManager==null)return;
    try{
      if(active){
        if(!messengerCallAudioModeActive)previousMessengerAudioMode=messengerAudioManager.getMode();
        messengerAudioManager.setMode(AudioManager.MODE_IN_COMMUNICATION);
        messengerCallAudioModeActive=true;
      }else if(messengerCallAudioModeActive){
        if(Build.VERSION.SDK_INT>=31)messengerAudioManager.clearCommunicationDevice();
        else messengerAudioManager.setSpeakerphoneOn(false);
        messengerAudioManager.setMode(previousMessengerAudioMode);
        messengerCallAudioModeActive=false;
      }
    }catch(Exception e){android.util.Log.w("SuhasMessenger","Could not change call audio mode",e);}
  }

  private void refreshNativeFcmToken(){
    if(!isMessenger())return;
    FirebaseMessaging.getInstance().getToken().addOnCompleteListener(task->{
      if(!task.isSuccessful()){
        android.util.Log.w("SuhasMessenger","Could not retrieve Firebase registration token",task.getException());
        return;
      }
      String value=task.getResult();
      if(value!=null&&!value.isEmpty())
        getSharedPreferences("suhas_fcm",MODE_PRIVATE).edit().putString("pending_token",value).apply();
    });
  }

  // Ask for all native communication permissions on the first app launch,
  // so audio/video calls do not trigger a permission dialog at call time.
  private void requestStartupPermissions(){
    // Messenger re-checks every launch; preserve the existing one-time flow for SuhasNet.
    android.content.SharedPreferences prefs=getSharedPreferences("suhas_startup_permissions",MODE_PRIVATE);
    if(!isMessenger() && prefs.getBoolean("asked_v2",false)){
      requestFullScreenCallAccess();
      requestBatteryExemptionOnce();
      return;
    }
    ArrayList<String> missing=new ArrayList<>();
    if(checkSelfPermission(Manifest.permission.CAMERA)!=PackageManager.PERMISSION_GRANTED)
      missing.add(Manifest.permission.CAMERA);
    if(checkSelfPermission(Manifest.permission.RECORD_AUDIO)!=PackageManager.PERMISSION_GRANTED)
      missing.add(Manifest.permission.RECORD_AUDIO);
    if(Build.VERSION.SDK_INT>=31&&checkSelfPermission(Manifest.permission.BLUETOOTH_CONNECT)!=PackageManager.PERMISSION_GRANTED)
      missing.add(Manifest.permission.BLUETOOTH_CONNECT);
    if(Build.VERSION.SDK_INT>=33){if(checkSelfPermission(Manifest.permission.READ_MEDIA_AUDIO)!=PackageManager.PERMISSION_GRANTED)missing.add(Manifest.permission.READ_MEDIA_AUDIO);}
    else if(checkSelfPermission(Manifest.permission.READ_EXTERNAL_STORAGE)!=PackageManager.PERMISSION_GRANTED)missing.add(Manifest.permission.READ_EXTERNAL_STORAGE);
    if(!missing.isEmpty()) requestPermissions(missing.toArray(new String[0]),704);
    else {
      prefs.edit().putBoolean("asked_v2",true).apply();
      requestFullScreenCallAccess();
      requestBatteryExemptionOnce();
    }
  }

  private void requestUpdateNotifications(){
    if(Build.VERSION.SDK_INT<33 || checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS)==PackageManager.PERMISSION_GRANTED)return;
    android.content.SharedPreferences prefs=getSharedPreferences("suhas_update_permission",MODE_PRIVATE);
    boolean requested=prefs.getBoolean("requested",false);
    if(requested && !shouldShowRequestPermissionRationale(Manifest.permission.POST_NOTIFICATIONS)){
      new AlertDialog.Builder(this).setTitle("Enable update notifications")
        .setMessage("Allow notifications so this app can alert you when its own update is ready.")
        .setPositiveButton("Open Settings",(d,w)->{
          try{Intent i=new Intent(android.provider.Settings.ACTION_APP_NOTIFICATION_SETTINGS);
            i.putExtra(android.provider.Settings.EXTRA_APP_PACKAGE,getPackageName());startActivity(i);}
          catch(Exception ignored){}
        }).setNegativeButton("Later",null).show();
      return;
    }
    requestPermissions(new String[]{Manifest.permission.POST_NOTIFICATIONS},713);
  }

  private void requestBatteryExemptionOnce(){
    if(!isMessenger())return;
    android.os.PowerManager pm=(android.os.PowerManager)getSystemService(POWER_SERVICE);
    if(pm==null||pm.isIgnoringBatteryOptimizations(getPackageName()))return;
    try{
      new AlertDialog.Builder(this).setTitle("Allow incoming calls in the background")
        .setMessage("To receive SUHAS Messenger calls while the screen is off, allow the app to run without battery restrictions.")
        .setPositiveButton("Allow",(d,w)->{
          try{startActivity(new Intent(android.provider.Settings.ACTION_REQUEST_IGNORE_BATTERY_OPTIMIZATIONS,Uri.parse("package:"+getPackageName())));}
          catch(Exception e){try{startActivity(new Intent(android.provider.Settings.ACTION_IGNORE_BATTERY_OPTIMIZATION_SETTINGS));}catch(Exception ignored){}}
        }).setNegativeButton("Later",null).show();
    }catch(Exception ignored){}
  }
  private void requestFullScreenCallAccess(){
    if(!isMessenger()||Build.VERSION.SDK_INT<34)return;
    android.app.NotificationManager manager=getSystemService(android.app.NotificationManager.class);
    if(manager==null||manager.canUseFullScreenIntent())return;
    new AlertDialog.Builder(this).setTitle("Enable full-screen call alerts")
      .setMessage("Allow SUHAS Messenger to show incoming calls over the lock screen. This is required for full-screen ringing on Android 14 and newer.")
      .setPositiveButton("Open Settings",(d,w)->{
        try{startActivity(new Intent(android.provider.Settings.ACTION_MANAGE_APP_USE_FULL_SCREEN_INTENT,Uri.parse("package:"+getPackageName())));}
        catch(Exception e){Toast.makeText(this,"Enable full-screen alerts from Android Special app access settings.",Toast.LENGTH_LONG).show();}
      }).setNegativeButton("Later",null).show();
  }

  private GradientDrawable bg(String c,int r){GradientDrawable d=new GradientDrawable();d.setColor(Color.parseColor(c));d.setCornerRadius(r);return d;}
  private TextView label(String s,int size,String color,boolean bold){
    TextView t=new TextView(this);t.setText(s);t.setTextSize(size);t.setTextColor(Color.parseColor(color));
    if(bold)t.setTypeface(Typeface.DEFAULT,Typeface.BOLD);return t;
  }
  private LinearLayout col(){LinearLayout l=new LinearLayout(this);l.setOrientation(1);return l;}
  private LinearLayout row(){LinearLayout l=new LinearLayout(this);l.setOrientation(0);l.setGravity(Gravity.CENTER_VERTICAL);return l;}
  private LinearLayout.LayoutParams lp(int w,int h){return new LinearLayout.LayoutParams(w,h);}
  private void frame(String title,boolean withNav){
    root=col();root.setBackgroundColor(Color.parseColor(BG));
    LinearLayout bar=row();bar.setPadding(18,12,14,12);bar.setBackgroundColor(Color.parseColor(BLUE));
    TextView mark=label(isMessenger()?"S | M":"S | N",22,YELLOW,true);bar.addView(mark,lp(-2,-2));
    TextView name=label("  "+title,18,"#FFFFFF",true);bar.addView(name,new LinearLayout.LayoutParams(0,-2,1));
    TextView menu=label("⋮",28,"#FFFFFF",true);menu.setGravity(Gravity.CENTER);bar.addView(menu,lp(34,42));menu.setOnClickListener(v->menu());
    root.addView(bar);
    ScrollView scroll=new ScrollView(this);body=col();body.setPadding(14,14,14,18);scroll.addView(body);
    root.addView(scroll,new LinearLayout.LayoutParams(-1,0,1));
    if(withNav&&!isMessenger()) bottomNav();
    setContentView(root);
  }
  private void bottomNav(){
    nav=row();nav.setBackgroundColor(Color.WHITE);nav.setPadding(3,5,3,5);
    String[] tabs={"Home","Friends","Video","Reels","Alerts","Profile"};
    for(String tab:tabs){
      TextView b=label(tab,10,page.equals(tab)?BLUE:"#667085",page.equals(tab));b.setGravity(Gravity.CENTER);
      nav.addView(b,new LinearLayout.LayoutParams(0,52,1));b.setOnClickListener(v->{page=tab;showPage();});
    }
    root.addView(nav);
  }
  private void card(String title,String detail,String action,Runnable click){
    LinearLayout c=col();c.setBackground(bg("#FFFFFF",16));c.setPadding(16,14,16,14);
    LinearLayout.LayoutParams p=lp(-1,-2);p.bottomMargin=10;body.addView(c,p);
    c.addView(label(title,17,"#172B4D",true));
    TextView d=label(detail,13,"#667085",false);LinearLayout.LayoutParams dp=lp(-1,-2);dp.topMargin=5;c.addView(d,dp);
    if(action!=null){TextView a=label(action+"   ›",14,BLUE,true);a.setPadding(0,12,0,0);c.addView(a);c.setOnClickListener(v->click.run());}
  }
  private void showPage(){
    frame(appName(),true);
    if(isMessenger()){showMessenger();restoreRingtoneFromServer();return;}
    switch(page){
      case "Home":
        card("Welcome to Suhas Net","Your professional network by SUHAS GROUP.",null,null);
        card("Create a post","Share an update with your connections.","Create post",()->info("Post composer","The native post composer and existing feed API are in the next migration stage."));
        card("My network","Connect with colleagues and professionals.","Open friends",()->{page="Friends";showPage();});
        card("Jobs & Careers","Explore professional opportunities.","Explore",()->info("Careers","Native careers integration is planned next."));
        break;
      case "Friends":card("My Network","Native friends and connection-request data adapter is not connected yet.","Refresh",()->info("Network","No existing user records were changed."));break;
      case "Video":card("Video","Native video feed and upload experience.","Next stage",()->{});break;
      case "Reels":card("Reels","Native short-video experience.","Next stage",()->{});break;
      case "Alerts":card("Notifications","Native notification centre.","Refresh",()->info("Notifications","Notification data integration is in progress."));break;
      case "Profile":card("My Profile",email,"Sign out",()->signOut());break;
    }
  }
  private void showMessenger(){
    root=col();root.setBackgroundColor(Color.WHITE);
    messengerWebView=new WebView(this);messengerWebView.setBackgroundColor(Color.WHITE);messengerWebView.setOverScrollMode(View.OVER_SCROLL_NEVER);
    WebSettings settings=messengerWebView.getSettings();settings.setJavaScriptEnabled(true);settings.setDomStorageEnabled(true);settings.setDatabaseEnabled(true);settings.setCacheMode(WebSettings.LOAD_DEFAULT);settings.setMediaPlaybackRequiresUserGesture(false);settings.setAllowFileAccess(false);settings.setAllowContentAccess(true);settings.setSupportMultipleWindows(false);settings.setMixedContentMode(WebSettings.MIXED_CONTENT_NEVER_ALLOW);
    settings.setUserAgentString(settings.getUserAgentString()+" SuhasMessengerNative/2.1 SuhasGroupApp");messengerWebView.addJavascriptInterface(new NativeMessengerBridge(),"SuhasNative");
    messengerWebView.setWebViewClient(new WebViewClient(){
      @Override public boolean shouldOverrideUrlLoading(WebView v,WebResourceRequest r){return routeMessengerUrl(r.getUrl());}
      @Override public boolean shouldOverrideUrlLoading(WebView v,String u){return routeMessengerUrl(Uri.parse(u));}
      @Override public void onReceivedSslError(WebView v,SslErrorHandler h,SslError e){h.cancel();}
      @Override public void onPageFinished(WebView v,String url){if(messengerSwipeRefresh!=null)messengerSwipeRefresh.setRefreshing(false);if(!pendingIncomingCallId.isEmpty())dispatchPendingIncomingCall(0);}
      @Override public void onReceivedError(WebView v,WebResourceRequest r,WebResourceError e){if(r.isForMainFrame()){if(messengerSwipeRefresh!=null)messengerSwipeRefresh.setRefreshing(false);runOnUiThread(()->Toast.makeText(MainActivity.this,"Messenger connection failed. Check your internet and retry.",Toast.LENGTH_LONG).show());}}
    });
    messengerWebView.setWebChromeClient(new WebChromeClient(){
      @Override public void onPermissionRequest(PermissionRequest r){runOnUiThread(()->requestMessengerPermission(r));}
      @Override public boolean onShowFileChooser(WebView v,ValueCallback<Uri[]> cb,FileChooserParams p){
        if(fileChooserCallback!=null)fileChooserCallback.onReceiveValue(null);fileChooserCallback=cb;
        Intent i=new Intent(Intent.ACTION_OPEN_DOCUMENT);i.addCategory(Intent.CATEGORY_OPENABLE);i.setType("*/*");i.putExtra(Intent.EXTRA_ALLOW_MULTIPLE,true);
        try{startActivityForResult(i,FILE_CHOOSER_REQUEST);return true;}catch(ActivityNotFoundException e){fileChooserCallback=null;return false;}
      }
    });
    messengerSwipeRefresh=new SwipeRefreshLayout(this);
    messengerSwipeRefresh.setColorSchemeColors(Color.parseColor(BLUE),Color.parseColor(YELLOW));
    messengerSwipeRefresh.setOnChildScrollUpCallback((parent,child)->messengerWebView!=null&&messengerWebView.canScrollVertically(-1));
    messengerSwipeRefresh.setOnRefreshListener(()->{
      if(messengerWebView!=null){
        String current=messengerWebView.getUrl();
        messengerWebView.reload();
        if(current==null)messengerWebView.loadUrl(messengerLaunchUrl());
      }else messengerSwipeRefresh.setRefreshing(false);
    });
    messengerSwipeRefresh.addView(messengerWebView,new SwipeRefreshLayout.LayoutParams(-1,-1));
    root.addView(messengerSwipeRefresh,new LinearLayout.LayoutParams(-1,0,1));setContentView(root);messengerWebView.loadUrl(messengerLaunchUrl());
  }
  private void readCallIntent(Intent intent){
    pendingPeer="";pendingCallType="";pendingIncomingCallId="";pendingPeerEmail="";
    Uri data=intent==null?null:intent.getData();
    if(data==null||!"suhasmessenger".equalsIgnoreCase(data.getScheme()))return;
    String host=data.getHost()==null?"":data.getHost().toLowerCase();
    if("chat".equals(host)){
      String chatUid=data.getLastPathSegment();
      if(chatUid!=null&&chatUid.matches("(?i)[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}"))pendingPeer=chatUid;
      return;
    }
    if(!"call".equals(host))return;
    String em=data.getQueryParameter("email");
    if(em!=null&&em.matches("(?i)[^@\\s]+@[^@\\s]+\\.[^@\\s]+")){pendingPeerEmail=em;String t0=data.getQueryParameter("type");pendingCallType="video".equalsIgnoreCase(t0)?"video":"audio";}
    // Parse the incoming call ID independently from caller identity. The caller
    // identifier may be an email or another non-UUID value; that must not prevent
    // the lock-screen call UI from opening for a valid incoming call ID.
    String incoming=data.getQueryParameter("incomingCall");
    if(incoming!=null&&incoming.matches("(?i)[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}"))
      pendingIncomingCallId=incoming;
    String uid=data.getLastPathSegment();
    if(uid!=null&&uid.matches("(?i)[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}")){
      pendingPeer=uid;String type=data.getQueryParameter("type");pendingCallType="video".equalsIgnoreCase(type)?"video":"audio";
    }
    if(!pendingIncomingCallId.isEmpty()){
      if(Build.VERSION.SDK_INT>=27){setShowWhenLocked(true);setTurnScreenOn(true);}
      getWindow().addFlags(WindowManager.LayoutParams.FLAG_SHOW_WHEN_LOCKED|WindowManager.LayoutParams.FLAG_TURN_SCREEN_ON);
      // Keep the native ringtone/vibration service running while the full-screen
      // incoming-call UI is displayed. It is stopped only after Answer/Decline.
    }else{
      if(Build.VERSION.SDK_INT>=27){setShowWhenLocked(false);setTurnScreenOn(false);}
      getWindow().clearFlags(WindowManager.LayoutParams.FLAG_SHOW_WHEN_LOCKED|WindowManager.LayoutParams.FLAG_TURN_SCREEN_ON);
    }
  }
  private String messengerLaunchUrl(){
    Uri.Builder b=Uri.parse(MESSENGER_NATIVE_URL).buildUpon();
    if(!pendingPeer.isEmpty())b.appendQueryParameter("u",pendingPeer);
    if(!pendingPeerEmail.isEmpty())b.appendQueryParameter("e",pendingPeerEmail);
    if(!pendingCallType.isEmpty()&&(!pendingPeer.isEmpty()||!pendingPeerEmail.isEmpty())&&pendingIncomingCallId.isEmpty())b.appendQueryParameter("call",pendingCallType);
    if(!pendingIncomingCallId.isEmpty())b.appendQueryParameter("incomingCall",pendingIncomingCallId);
    return b.build().toString();
  }
  private void dispatchPendingIncomingCall(int attempt){
    if(messengerWebView==null||pendingIncomingCallId.isEmpty())return;
    final String callId=pendingIncomingCallId;
    messengerWebView.evaluateJavascript("(function(){return !!(window.SuhasMessenger&&window.SuhasMessenger.handleIncomingCallIntent)})()",ready->{
      if("true".equals(ready)){
        messengerWebView.evaluateJavascript("window.SuhasMessenger.handleIncomingCallIntent('"+callId+"')",null);
      }else if(attempt<120){
        new Handler(Looper.getMainLooper()).postDelayed(()->dispatchPendingIncomingCall(attempt+1),250);
      }
    });
  }

  @Override protected void onNewIntent(Intent intent){
    super.onNewIntent(intent);setIntent(intent);readCallIntent(intent);
    if(!pendingIncomingCallId.isEmpty()){
      // Never reload the call WebView; that would destroy the active WebRTC session.
      dispatchPendingIncomingCall(0);
    }else if(messengerWebView!=null)messengerWebView.loadUrl(messengerLaunchUrl());
  }
  private boolean routeMessengerUrl(Uri u){
    String scheme=u.getScheme()==null?"":u.getScheme().toLowerCase();
    if(scheme.equals("http")||scheme.equals("https")){String h=u.getHost()==null?"":u.getHost().toLowerCase();if(h.equals(TRUSTED_HOST)||h.endsWith(".supabase.co")||h.equals("cdn.jsdelivr.net")||h.equals("unpkg.com")||h.equals("fonts.googleapis.com")||h.equals("fonts.gstatic.com"))return false;try{startActivity(new Intent(Intent.ACTION_VIEW,u));}catch(Exception ignored){}return true;}
    if(scheme.equals("about")||scheme.equals("blob")||scheme.equals("data"))return false;try{startActivity(new Intent(Intent.ACTION_VIEW,u));}catch(Exception ignored){}return true;
  }
  private void requestMessengerPermission(PermissionRequest r){
    if(r==null)return;
    Uri origin=r.getOrigin();
    if(origin==null||!"https".equalsIgnoreCase(origin.getScheme())||!TRUSTED_HOST.equalsIgnoreCase(origin.getHost())){r.deny();return;}
    boolean cam=false,mic=false;
    for(String resource:r.getResources()){
      if(PermissionRequest.RESOURCE_VIDEO_CAPTURE.equals(resource))cam=true;
      if(PermissionRequest.RESOURCE_AUDIO_CAPTURE.equals(resource))mic=true;
    }
    if(!cam&&!mic){r.deny();return;}
    ArrayList<String> missing=new ArrayList<>();
    if(cam&&checkSelfPermission(Manifest.permission.CAMERA)!=PackageManager.PERMISSION_GRANTED)missing.add(Manifest.permission.CAMERA);
    if(mic&&checkSelfPermission(Manifest.permission.RECORD_AUDIO)!=PackageManager.PERMISSION_GRANTED)missing.add(Manifest.permission.RECORD_AUDIO);
    if(!missing.isEmpty()){
      if(pendingWebPermission!=null)pendingWebPermission.deny();
      pendingWebPermission=r;
      requestPermissions(missing.toArray(new String[0]),MEDIA_PERMISSION_REQUEST);
      return;
    }
    grantMessengerResources(r);
  }
  private void grantMessengerResources(PermissionRequest r){ArrayList<String> a=new ArrayList<>();for(String x:r.getResources()){if(PermissionRequest.RESOURCE_VIDEO_CAPTURE.equals(x)&&checkSelfPermission(Manifest.permission.CAMERA)==PackageManager.PERMISSION_GRANTED)a.add(x);if(PermissionRequest.RESOURCE_AUDIO_CAPTURE.equals(x)&&checkSelfPermission(Manifest.permission.RECORD_AUDIO)==PackageManager.PERMISSION_GRANTED)a.add(x);}if(a.isEmpty())r.deny();else r.grant(a.toArray(new String[0]));}
  public final class NativeMessengerBridge{
    @JavascriptInterface public String getSessionJson(){try{JSONObject o=new JSONObject();o.put("access_token",token);o.put("refresh_token",refresh);o.put("email",email);return o.toString();}catch(Exception e){return "{}";}}
    @JavascriptInterface public void updateSession(String access,String refreshToken,String userEmail){
      if(access==null||access.isEmpty()||refreshToken==null||refreshToken.isEmpty())return;
      runOnUiThread(()->{token=access;refresh=refreshToken;if(userEmail!=null&&!userEmail.isEmpty())email=userEmail;
        if(session!=null)session.edit().putString("access_token",token).putString("refresh_token",refresh).putString("email",email).apply();});
    }
    @JavascriptInterface public String getPendingFcmToken(){
      return getSharedPreferences("suhas_fcm",MODE_PRIVATE).getString("pending_token","");
    }
    @JavascriptInterface public void clearPendingFcmToken(String registeredToken){
      if(registeredToken==null||registeredToken.isEmpty())return;
      android.content.SharedPreferences prefs=getSharedPreferences("suhas_fcm",MODE_PRIVATE);
      String pending=prefs.getString("pending_token","");
      if(registeredToken.equals(pending))prefs.edit().remove("pending_token").putString("registered_token",registeredToken).apply();
    }
    @JavascriptInterface public boolean hasRegisteredFcmToken(){
      android.content.SharedPreferences prefs=getSharedPreferences("suhas_fcm",MODE_PRIVATE);
      return prefs.getString("pending_token","").isEmpty() && !prefs.getString("registered_token","").isEmpty();
    }
    @JavascriptInterface public void logout(){runOnUiThread(()->signOut());}
    @JavascriptInterface public void beginCallAudioMode(){setMessengerCallAudioMode(true);}
    @JavascriptInterface public void startRingbackTone(){runOnUiThread(()->startMessengerRingbackTone());}
    @JavascriptInterface public void stopRingbackTone(){runOnUiThread(()->stopMessengerRingbackTone());}
    @JavascriptInterface public void endCallAudioMode(){setMessengerCallAudioMode(false);}
    @JavascriptInterface public void setCallSpeakerphone(boolean enabled){
      runOnUiThread(()->{
        try{
          if(messengerAudioManager==null)messengerAudioManager=(AudioManager)getSystemService(AUDIO_SERVICE);
          if(messengerAudioManager==null)return;
          if(Build.VERSION.SDK_INT>=31){
            android.media.AudioDeviceInfo wanted=null;
            for(android.media.AudioDeviceInfo device:messengerAudioManager.getAvailableCommunicationDevices()){
              int type=device.getType();
              if(enabled&&type==android.media.AudioDeviceInfo.TYPE_BUILTIN_SPEAKER){wanted=device;break;}
              if(!enabled&&type==android.media.AudioDeviceInfo.TYPE_BUILTIN_EARPIECE)wanted=device;
            }
            if(wanted!=null)messengerAudioManager.setCommunicationDevice(wanted);
            else if(!enabled)messengerAudioManager.clearCommunicationDevice();
            else messengerAudioManager.setSpeakerphoneOn(true);
          }else messengerAudioManager.setSpeakerphoneOn(enabled);
        }catch(Exception e){android.util.Log.w("SuhasMessenger","Could not change call speaker route",e);}
      });
    }
    @JavascriptInterface public void selectCallerRingtone(){runOnUiThread(()->showCallerRingtonePicker());}
    @JavascriptInterface public String getCallSettings(){return CallPrefs.toJson(MainActivity.this).toString();}
    @JavascriptInterface public boolean setCallSetting(String key,String value){return CallPrefs.set(MainActivity.this,key,value);}
    @JavascriptInterface public void resetCallSettings(){CallPrefs.reset(MainActivity.this);}
    @JavascriptInterface public void testCallAlert(){
      runOnUiThread(()->{try{
        Intent ring=new Intent(MainActivity.this,CallRingService.class).setAction(CallRingService.ACTION_START)
          .putExtra("test",true).putExtra("caller_name","Test call").putExtra("call_type","audio");
        if(Build.VERSION.SDK_INT>=26)startForegroundService(ring);else startService(ring);
      }catch(Exception e){Toast.makeText(MainActivity.this,"Could not start the test alert.",Toast.LENGTH_LONG).show();}});
    }
    @JavascriptInterface public void startIncomingCallAlert(String callId,String callerId,String callerName,String callType){
      if(!isMessenger())return;
      runOnUiThread(()->{
        try{
          Intent ring=new Intent(MainActivity.this,CallRingService.class).setAction(CallRingService.ACTION_START)
            .putExtra("call_id",callId==null?"":callId).putExtra("caller_id",callerId==null?"":callerId)
            .putExtra("caller_name",callerName==null?"SUHAS member":callerName)
            .putExtra("call_type","video".equals(callType)?"video":"audio").putExtra("ttl_ms",45000L);
          if(Build.VERSION.SDK_INT>=26)startForegroundService(ring);else startService(ring);
        }catch(Exception e){android.util.Log.e("SuhasMessenger","Could not start native incoming-call ringtone",e);}
      });
    }
    @JavascriptInterface public void stopCallAlert(){runOnUiThread(()->CallRingService.stop(MainActivity.this));}
    @JavascriptInterface public String getCallHealth(){
      try{
        org.json.JSONObject o=new org.json.JSONObject();
        android.app.NotificationManager nm=getSystemService(android.app.NotificationManager.class);
        android.os.PowerManager pm=(android.os.PowerManager)getSystemService(POWER_SERVICE);
        o.put("notifications",nm!=null&&nm.areNotificationsEnabled());
        o.put("full_screen",Build.VERSION.SDK_INT<34||(nm!=null&&nm.canUseFullScreenIntent()));
        o.put("battery",pm!=null&&pm.isIgnoringBatteryOptimizations(getPackageName()));
        o.put("microphone",checkSelfPermission(Manifest.permission.RECORD_AUDIO)==PackageManager.PERMISSION_GRANTED);
        o.put("camera",checkSelfPermission(Manifest.permission.CAMERA)==PackageManager.PERMISSION_GRANTED);
        return o.toString();
      }catch(Exception e){return "{}";}
    }
    @JavascriptInterface public void openSystemSetting(String which){
      runOnUiThread(()->{try{
        Intent i;
        if("battery".equals(which)){i=new Intent(android.provider.Settings.ACTION_REQUEST_IGNORE_BATTERY_OPTIMIZATIONS,Uri.parse("package:"+getPackageName()));}
        else if("full_screen".equals(which)&&Build.VERSION.SDK_INT>=34){i=new Intent(android.provider.Settings.ACTION_MANAGE_APP_USE_FULL_SCREEN_INTENT,Uri.parse("package:"+getPackageName()));}
        else if("notifications".equals(which)){i=new Intent(android.provider.Settings.ACTION_APP_NOTIFICATION_SETTINGS).putExtra(android.provider.Settings.EXTRA_APP_PACKAGE,getPackageName());}
        else if("sound".equals(which)){i=new Intent(android.provider.Settings.ACTION_SOUND_SETTINGS);}
        else {i=new Intent(android.provider.Settings.ACTION_APPLICATION_DETAILS_SETTINGS,Uri.parse("package:"+getPackageName()));}
        startActivity(i);
      }catch(Exception e){try{startActivity(new Intent(android.provider.Settings.ACTION_APPLICATION_DETAILS_SETTINGS,Uri.parse("package:"+getPackageName())));}catch(Exception ignored){}}});
    }
    @JavascriptInterface public String getCallerRingtoneName(){return getSharedPreferences("suhas_call_settings",MODE_PRIVATE).getString("ringtone_name","Default device ringtone");}
    @JavascriptInterface public void openNetProfile(String uid){
      if(uid==null||!uid.matches("(?i)[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}"))return;
      runOnUiThread(()->{
        Uri deep=Uri.parse("suhasnet://profile/"+uid);Intent open=new Intent(Intent.ACTION_VIEW,deep);open.setPackage(BuildConfig.PEER_APP_ID);
        try{startActivity(open);}catch(ActivityNotFoundException e){
          Uri web=Uri.parse("https://suhasgroup.pages.dev/social-legacy.html#/in/"+uid);
          try{startActivity(new Intent(Intent.ACTION_VIEW,web));}catch(Exception ignored){Toast.makeText(MainActivity.this,"Suhas Net profile could not be opened.",Toast.LENGTH_LONG).show();}
        }
      });
    }
  }
  private static final String[] SERVER_RING_NAMES={"Classic Telephone","Digital Beeps","Marimba Run","Xylophone Sparkle","Glass Wind Chimes","Temple Gong","Synth Pulse","Arcade Chip","Sci-Fi Sweep","Acoustic Guitar Strum","Funk Bass Groove","Drum Beat","Vibrating Buzz","Morning Birds","Water Drops","Brass Fanfare","Soft Flute","Harp Glide","Kalimba Pluck","Alert Siren"};
  private static String ringUrl(int i){return "https://suhasgroup.pages.dev/suhasmess/ringtones/ring-"+String.format(java.util.Locale.US,"%02d",i+1)+".wav";}
  private void showCallerRingtonePicker(){
    if(!isMessenger())return;
    String selectedName=getSharedPreferences("suhas_call_settings",MODE_PRIVATE).getString("ringtone_name","");
    int checked=-1;for(int i=0;i<SERVER_RING_NAMES.length;i++)if(SERVER_RING_NAMES[i].equals(selectedName)){checked=i;break;}
    final int[] chosen={checked};
    AlertDialog dialog=new AlertDialog.Builder(this).setTitle("Caller Ringtone")
      .setSingleChoiceItems(SERVER_RING_NAMES,checked,(d,w)->{
        if(w>=0&&w<SERVER_RING_NAMES.length){chosen[0]=w;previewServerCallerRingtone(w);}
      })
      .setPositiveButton("Save",null)
      .setNegativeButton("Choose from device",null).create();
    dialog.setOnDismissListener(d->stopCallerRingtonePreview());
    dialog.setOnShowListener(d->{
      dialog.getButton(AlertDialog.BUTTON_POSITIVE).setOnClickListener(v->{
        if(chosen[0]<0||chosen[0]>=SERVER_RING_NAMES.length){Toast.makeText(this,"Select a ringtone first, then save it.",Toast.LENGTH_SHORT).show();return;}
        int idx=chosen[0];stopCallerRingtonePreview();dialog.dismiss();applyServerRingtone(idx,true);
      });
      dialog.getButton(AlertDialog.BUTTON_NEGATIVE).setOnClickListener(v->{stopCallerRingtonePreview();dialog.dismiss();chooseCallerRingtoneFile();});
    });
    dialog.show();
  }
  private void stopCallerRingtonePreview(){
    MediaPlayer player=callerRingtonePreview;callerRingtonePreview=null;
    if(player!=null){try{if(player.isPlaying())player.stop();}catch(Exception ignored){}try{player.release();}catch(Exception ignored){}}
  }
  private MediaPlayer newCallerRingtonePreview(){
    stopCallerRingtonePreview();
    MediaPlayer player=new MediaPlayer();callerRingtonePreview=player;
    player.setAudioStreamType(AudioManager.STREAM_RING);
    player.setOnPreparedListener(mp->{if(callerRingtonePreview==mp)mp.start();});
    player.setOnCompletionListener(mp->{if(callerRingtonePreview==mp){callerRingtonePreview=null;try{mp.release();}catch(Exception ignored){}}});
    player.setOnErrorListener((mp,what,extra)->{
      if(callerRingtonePreview==mp)callerRingtonePreview=null;
      try{mp.release();}catch(Exception ignored){}
      Toast.makeText(this,"Could not preview this ringtone. Try another tone.",Toast.LENGTH_LONG).show();return true;
    });
    return player;
  }
  private void previewServerCallerRingtone(int idx){
    try{MediaPlayer player=newCallerRingtonePreview();player.setDataSource(ringUrl(idx));player.prepareAsync();}
    catch(Exception e){stopCallerRingtonePreview();Toast.makeText(this,"Ringtone preview failed. Check your connection.",Toast.LENGTH_LONG).show();}
  }
  private void previewDeviceCallerRingtone(Uri uri){
    try{MediaPlayer player=newCallerRingtonePreview();player.setDataSource(this,uri);player.prepareAsync();}
    catch(Exception e){stopCallerRingtonePreview();Toast.makeText(this,"Could not preview this audio file.",Toast.LENGTH_LONG).show();}
  }
  private void confirmDeviceCallerRingtone(Uri uri,String name){
    previewDeviceCallerRingtone(uri);
    AlertDialog dialog=new AlertDialog.Builder(this).setTitle("Save caller ringtone")
      .setMessage(name==null?"Selected audio file":"Playing: "+name)
      .setPositiveButton("Save",null)
      .setNegativeButton("Cancel",null).create();
    dialog.setOnDismissListener(d->stopCallerRingtonePreview());
    dialog.setOnShowListener(d->dialog.getButton(AlertDialog.BUTTON_POSITIVE).setOnClickListener(v->{
      stopCallerRingtonePreview();dialog.dismiss();saveCallerRingtone(uri,name,true);syncRingtoneToServer(null,name,uri);
    }));
    dialog.show();
  }
  private void applyServerRingtone(int idx,boolean pushToServer){
    Toast.makeText(this,"Saving ringtone…",Toast.LENGTH_SHORT).show();
    IO.execute(()->{try{
      File f=new File(getCacheDir(),"ring-"+(idx+1)+".wav");
      HttpURLConnection c=(HttpURLConnection)new URL(ringUrl(idx)).openConnection();c.setConnectTimeout(15000);c.setReadTimeout(30000);
      try(InputStream in=c.getInputStream();FileOutputStream out=new FileOutputStream(f)){byte[] b=new byte[8192];int n;while((n=in.read(b))!=-1)out.write(b,0,n);}
      c.disconnect();
      runOnUiThread(()->{
        try{
          Uri src=Uri.fromFile(f),saved=src;
          if(Build.VERSION.SDK_INT>=29)saved=copyCallerRingtoneToMediaStore(src,"Suhas-"+SERVER_RING_NAMES[idx]+".wav");
          saveCallerRingtone(saved,SERVER_RING_NAMES[idx],false);
          if(pushToServer)syncRingtoneToServer("ring-"+String.format(java.util.Locale.US,"%02d",idx+1),SERVER_RING_NAMES[idx],null);
        }catch(Exception e){Toast.makeText(this,"Could not save this ringtone.",Toast.LENGTH_LONG).show();}
      });
    }catch(Exception e){runOnUiThread(()->Toast.makeText(this,"Ringtone download failed. Check your connection.",Toast.LENGTH_LONG).show());}});
  }
  private String uidFromToken(){try{String[] p=token.split("\\.");String j=new String(android.util.Base64.decode(p[1],android.util.Base64.URL_SAFE|android.util.Base64.NO_PADDING|android.util.Base64.NO_WRAP),StandardCharsets.UTF_8);return new JSONObject(j).optString("sub");}catch(Exception e){return "";}}
  private int rest(String method,String path,String ctype,byte[] body,boolean upsert)throws Exception{
    HttpURLConnection c=(HttpURLConnection)new URL(BuildConfig.SUPABASE_URL+path).openConnection();
    c.setRequestMethod(method);c.setConnectTimeout(15000);c.setReadTimeout(30000);
    c.setRequestProperty("apikey",BuildConfig.SUPABASE_PUBLISHABLE_KEY);c.setRequestProperty("Authorization","Bearer "+token);
    if(ctype!=null)c.setRequestProperty("Content-Type",ctype);
    if(upsert){c.setRequestProperty("x-upsert","true");c.setRequestProperty("Prefer","resolution=merge-duplicates");}
    if(body!=null){c.setDoOutput(true);try(OutputStream o=c.getOutputStream()){o.write(body);}}
    int code=c.getResponseCode();c.disconnect();return code;
  }
  /** Saves the user's ringtone choice on the server so it follows the account to any device. */
  private void syncRingtoneToServer(String ringtoneId,String name,Uri customSource){
    final String uid=uidFromToken();if(uid.isEmpty())return;
    IO.execute(()->{try{
      String path=null;
      if(customSource!=null){
        ByteArrayOutputStream bo=new ByteArrayOutputStream();
        try(InputStream in=getContentResolver().openInputStream(customSource)){byte[] b=new byte[8192];int n;while((n=in.read(b))!=-1){bo.write(b,0,n);if(bo.size()>5*1024*1024)return;}}
        path=uid+"/custom";
        rest("POST","/storage/v1/object/user-ringtones/"+path,"application/octet-stream",bo.toByteArray(),true);
      }
      JSONObject row=new JSONObject();row.put("user_id",uid);row.put("ringtone_id",ringtoneId==null?JSONObject.NULL:ringtoneId);row.put("custom_path",path==null?JSONObject.NULL:path);row.put("name",name);row.put("updated_at",new java.text.SimpleDateFormat("yyyy-MM-dd'T'HH:mm:ss'Z'",java.util.Locale.US).format(new java.util.Date()));
      rest("POST","/rest/v1/suhas_user_ringtones?on_conflict=user_id","application/json",row.toString().getBytes(StandardCharsets.UTF_8),true);
    }catch(Exception e){android.util.Log.w("SuhasMessenger","Ringtone sync failed",e);}});
  }
  /** On a new device, bring back the ringtone the user saved on the server. */
  private void restoreRingtoneFromServer(){
    if(!isMessenger()||!getSharedPreferences("suhas_call_settings",MODE_PRIVATE).getString("ringtone_uri","").isEmpty())return;
    final String uid=uidFromToken();if(uid.isEmpty())return;
    IO.execute(()->{try{
      HttpURLConnection c=(HttpURLConnection)new URL(BuildConfig.SUPABASE_URL+"/rest/v1/suhas_user_ringtones?select=ringtone_id,custom_path,name&user_id=eq."+uid).openConnection();
      c.setRequestProperty("apikey",BuildConfig.SUPABASE_PUBLISHABLE_KEY);c.setRequestProperty("Authorization","Bearer "+token);
      if(c.getResponseCode()!=200)return;
      ByteArrayOutputStream bo=new ByteArrayOutputStream();try(InputStream in=c.getInputStream()){byte[] b=new byte[4096];int n;while((n=in.read(b))!=-1)bo.write(b,0,n);}
      org.json.JSONArray a=new org.json.JSONArray(bo.toString("UTF-8"));if(a.length()==0)return;
      JSONObject r=a.getJSONObject(0);String rid=r.optString("ringtone_id","");
      if(rid.startsWith("ring-")){int idx=Integer.parseInt(rid.substring(5))-1;if(idx>=0&&idx<SERVER_RING_NAMES.length)runOnUiThread(()->applyServerRingtone(idx,false));}
      else if(!r.isNull("custom_path")){
        File f=new File(getCacheDir(),"custom-ring.audio");
        HttpURLConnection d=(HttpURLConnection)new URL(BuildConfig.SUPABASE_URL+"/storage/v1/object/authenticated/user-ringtones/"+r.getString("custom_path")).openConnection();
        d.setRequestProperty("apikey",BuildConfig.SUPABASE_PUBLISHABLE_KEY);d.setRequestProperty("Authorization","Bearer "+token);
        try(InputStream in=d.getInputStream();FileOutputStream out=new FileOutputStream(f)){byte[] b=new byte[8192];int n;while((n=in.read(b))!=-1)out.write(b,0,n);}
        final String nm=r.optString("name","Saved ringtone");
        runOnUiThread(()->{try{Uri saved=Build.VERSION.SDK_INT>=29?copyCallerRingtoneToMediaStore(Uri.fromFile(f),"Suhas-"+nm):Uri.fromFile(f);saveCallerRingtone(saved,nm,false);}catch(Exception ignored){}});
      }
    }catch(Exception e){android.util.Log.w("SuhasMessenger","Ringtone restore failed",e);}});
  }
  private void chooseCallerRingtoneFile(){
    try{Intent i=new Intent(Intent.ACTION_OPEN_DOCUMENT);i.addCategory(Intent.CATEGORY_OPENABLE);i.setType("audio/*");
      i.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION|Intent.FLAG_GRANT_PERSISTABLE_URI_PERMISSION);startActivityForResult(i,CALLER_RINGTONE_FILE_REQUEST);
    }catch(Exception e){Toast.makeText(this,"Could not open device audio files.",Toast.LENGTH_LONG).show();}
  }
  private Uri copyCallerRingtoneToMediaStore(Uri source,String displayName)throws Exception{
    String safeName=displayName==null?"Suhas-Caller-Ringtone":displayName.replaceAll("[\\\\/:*?\"<>|]","_");
    String mime=getContentResolver().getType(source);if(mime==null||!mime.startsWith("audio/"))mime=(source.getPath()!=null&&source.getPath().endsWith(".wav"))||safeName.endsWith(".wav")?"audio/x-wav":"audio/mpeg";
    android.content.ContentValues values=new android.content.ContentValues();
    values.put(android.provider.MediaStore.MediaColumns.DISPLAY_NAME,safeName);
    values.put(android.provider.MediaStore.MediaColumns.MIME_TYPE,mime);
    values.put(android.provider.MediaStore.MediaColumns.RELATIVE_PATH,android.os.Environment.DIRECTORY_RINGTONES+"/SUHAS Messenger");
    values.put(android.provider.MediaStore.MediaColumns.IS_PENDING,1);
    values.put(android.provider.MediaStore.Audio.Media.IS_RINGTONE,1);
    Uri target=getContentResolver().insert(android.provider.MediaStore.Audio.Media.EXTERNAL_CONTENT_URI,values);
    if(target==null)throw new IOException("Could not create a ringtone media entry.");
    try(java.io.InputStream in=getContentResolver().openInputStream(source);
        java.io.OutputStream out=getContentResolver().openOutputStream(target,"w")){
      if(in==null||out==null)throw new IOException("Could not read selected audio file.");
      byte[] buffer=new byte[8192];int count;while((count=in.read(buffer))!=-1)out.write(buffer,0,count);out.flush();
    }catch(Exception e){getContentResolver().delete(target,null,null);throw e;}
    android.content.ContentValues ready=new android.content.ContentValues();ready.put(android.provider.MediaStore.MediaColumns.IS_PENDING,0);
    getContentResolver().update(target,ready,null,null);
    return target;
  }

  private void saveCallerRingtone(Uri uri,String name,boolean persist){
    if(uri==null)return;
    try{
      Uri savedUri=uri;
      if(persist){
        getContentResolver().takePersistableUriPermission(uri,Intent.FLAG_GRANT_READ_URI_PERMISSION);
        if(Build.VERSION.SDK_INT>=29){
          try{savedUri=copyCallerRingtoneToMediaStore(uri,name);}catch(Exception copyError){
            android.util.Log.w("SuhasMessenger","Could not copy ringtone into shared Ringtones storage; keeping selected source URI.",copyError);
          }
        }
      }
      getSharedPreferences("suhas_call_settings",MODE_PRIVATE).edit().putString("ringtone_uri",savedUri.toString())
        .putString("ringtone_name",name==null||name.trim().isEmpty()?"Device ringtone":name).apply();
      android.app.NotificationManager nm=getSystemService(android.app.NotificationManager.class);
      if(nm!=null&&Build.VERSION.SDK_INT>=26)for(android.app.NotificationChannel ch:nm.getNotificationChannels())
        if(ch.getId().startsWith("suhas_messenger_calls_"))nm.deleteNotificationChannel(ch.getId());
      Toast.makeText(this,"Caller ringtone saved: "+(name==null?"Ringtone":name),Toast.LENGTH_LONG).show();
    }catch(Exception e){Toast.makeText(this,"Could not save this ringtone. Choose another audio file.",Toast.LENGTH_LONG).show();}
  }

  @Override public void onRequestPermissionsResult(int code,String[] p,int[] g){super.onRequestPermissionsResult(code,p,g);if(code==713){getSharedPreferences("suhas_update_permission",MODE_PRIVATE).edit().putBoolean("requested",true).apply();return;}if(code==704){
      getSharedPreferences("suhas_startup_permissions",MODE_PRIVATE).edit().putBoolean("asked_v2",true).apply();
      requestFullScreenCallAccess();requestBatteryExemptionOnce();
    }if(code==MEDIA_PERMISSION_REQUEST&&pendingWebPermission!=null){PermissionRequest r=pendingWebPermission;pendingWebPermission=null;grantMessengerResources(r);}}
  @Override protected void onActivityResult(int code,int result,Intent data){
    super.onActivityResult(code,result,data);
    if(code==CALLER_RINGTONE_FILE_REQUEST&&result==RESULT_OK&&data!=null&&data.getData()!=null){
      Uri uri=data.getData();String name="Device ringtone";
      try(Cursor c=getContentResolver().query(uri,null,null,null,null)){if(c!=null&&c.moveToFirst()){int col=c.getColumnIndex(android.provider.OpenableColumns.DISPLAY_NAME);if(col>=0)name=c.getString(col);}}catch(Exception ignored){}
      confirmDeviceCallerRingtone(uri,name);return;
    }
    if(code==FILE_CHOOSER_REQUEST&&fileChooserCallback!=null){Uri[] out=null;
      if(result==RESULT_OK&&data!=null){if(data.getClipData()!=null){ClipData c=data.getClipData();out=new Uri[c.getItemCount()];for(int i=0;i<c.getItemCount();i++)out[i]=c.getItemAt(i).getUri();}else if(data.getData()!=null)out=new Uri[]{data.getData()};}
      fileChooserCallback.onReceiveValue(out);fileChooserCallback=null;
    }
  }

  private void menu(){
    String[] items=isMessenger()?new String[]{"Chats","People","Calls","Profile","Sign out"}:new String[]{"Home","Friends","Video","Reels","Alerts","Profile","Sign out"};
    new AlertDialog.Builder(this).setTitle(appName()).setItems(items,(d,w)->{
      if(items[w].equals("Sign out"))signOut();
      else if(isMessenger())info(items[w],"This native feature is being migrated.");
      else{page=items[w];showPage();}
    }).show();
  }
  private void info(String title,String msg){new AlertDialog.Builder(this).setTitle(title).setMessage(msg).setPositiveButton("OK",null).show();}
  private void login(){
    // Keep the Messenger welcome screen clear of the status bar and centered on
    // both compact phones and larger displays.
    root=col();root.setBackgroundColor(Color.WHITE);root.setFitsSystemWindows(true);
    ScrollView scroll=new ScrollView(this);scroll.setFillViewport(true);scroll.setClipToPadding(false);
    root.addView(scroll,new LinearLayout.LayoutParams(-1,-1));
    LinearLayout center=col();center.setGravity(Gravity.CENTER);center.setPadding(dp(26),dp(20),dp(26),dp(20));
    scroll.addView(center,new ScrollView.LayoutParams(-1,-1));
    ImageView logo=new ImageView(this);logo.setImageResource(R.mipmap.ic_launcher);
    logo.setScaleType(ImageView.ScaleType.FIT_CENTER);
    LinearLayout.LayoutParams imageP=lp(dp(142),dp(142));imageP.bottomMargin=dp(18);center.addView(logo,imageP);
    TextView title=label("Suhas Messenger",24,BLUE,true);title.setGravity(Gravity.CENTER);center.addView(title,lp(-1,-2));
    TextView subtitle=label("Stay connected with your people",13,"#667085",false);subtitle.setGravity(Gravity.CENTER);
    LinearLayout.LayoutParams subP=lp(-1,-2);subP.topMargin=dp(7);center.addView(subtitle,subP);
    LinearLayout actions=row();actions.setGravity(Gravity.CENTER);LinearLayout.LayoutParams actionP=lp(-1,dp(52));actionP.topMargin=dp(28);center.addView(actions,actionP);
    TextView signup=label("Sign Up",15,"#FFFFFF",true);signup.setGravity(Gravity.CENTER);signup.setBackground(bg(BLUE,14));
    TextView loginButton=label("Login",15,BLUE,true);loginButton.setGravity(Gravity.CENTER);loginButton.setBackground(bg("#EEF3FA",14));
    LinearLayout.LayoutParams buttonP=new LinearLayout.LayoutParams(0,-1,1);buttonP.rightMargin=dp(6);actions.addView(signup,buttonP);
    LinearLayout.LayoutParams loginP=new LinearLayout.LayoutParams(0,-1,1);loginP.leftMargin=dp(6);actions.addView(loginButton,loginP);
    TextView forgot=label("Forgot password?",12,BLUE,true);forgot.setGravity(Gravity.CENTER);
    LinearLayout.LayoutParams forgotP=lp(-1,dp(42));forgotP.topMargin=dp(10);center.addView(forgot,forgotP);
    signup.setOnClickListener(v->{try{startActivity(new Intent(Intent.ACTION_VIEW,Uri.parse("https://suhasgroup.pages.dev/suhasnet")));}catch(Exception e){info("Sign Up","Open https://suhasgroup.pages.dev/signup.html to create your Suhas Net account.");}});
    loginButton.setOnClickListener(v->showLoginForm());
    forgot.setOnClickListener(v->{try{startActivity(new Intent(Intent.ACTION_VIEW,Uri.parse("https://suhasgroup.pages.dev/reset.html")));}catch(Exception e){info("Forgot password","Open https://suhasgroup.pages.dev/reset.html to reset your password.");}});
    setContentView(root);
  }
  private void showLoginForm(){
    // Messenger-only authentication layout: no shared app header, safe-area aware,
    // vertically balanced and scrollable when the keyboard is open.
    getWindow().setSoftInputMode(WindowManager.LayoutParams.SOFT_INPUT_ADJUST_RESIZE);
    root=col();root.setBackgroundColor(Color.WHITE);root.setFitsSystemWindows(true);
    ScrollView scroll=new ScrollView(this);scroll.setFillViewport(true);scroll.setClipToPadding(false);
    LinearLayout.LayoutParams scrollP=lp(-1,-1);root.addView(scroll,scrollP);
    LinearLayout content=col();content.setGravity(Gravity.CENTER_HORIZONTAL);content.setPadding(dp(24),dp(22),dp(24),dp(24));
    scroll.addView(content,new ScrollView.LayoutParams(-1,-2));
    ImageView logo=new ImageView(this);logo.setImageResource(R.mipmap.ic_launcher);
    logo.setScaleType(ImageView.ScaleType.FIT_CENTER);
    LinearLayout.LayoutParams logoP=lp(dp(112),dp(112));logoP.bottomMargin=dp(12);content.addView(logo,logoP);
    TextView title=label("Suhas Messenger",24,BLUE,true);title.setGravity(Gravity.CENTER);content.addView(title,lp(-1,-2));
    TextView hint=label("Login with your existing account",14,"#667085",false);hint.setGravity(Gravity.CENTER);
    LinearLayout.LayoutParams hp=lp(-1,-2);hp.topMargin=dp(7);hp.bottomMargin=dp(22);content.addView(hint,hp);
    EditText em=new EditText(this);em.setHint("Email address");em.setSingleLine(true);em.setInputType(33);em.setTextSize(16);em.setTextColor(Color.parseColor("#172B4D"));em.setHintTextColor(Color.parseColor("#98A2B3"));em.setPadding(dp(15),0,dp(15),0);em.setBackground(bg("#F3F5F8",12));
    content.addView(em,new LinearLayout.LayoutParams(-1,dp(54)));if(!email.isEmpty())em.setText(email);
    EditText pw=new EditText(this);pw.setHint("Password");pw.setSingleLine(true);pw.setInputType(129);pw.setTextSize(16);pw.setTextColor(Color.parseColor("#172B4D"));pw.setHintTextColor(Color.parseColor("#98A2B3"));pw.setPadding(dp(15),0,dp(15),0);pw.setBackground(bg("#F3F5F8",12));
    LinearLayout.LayoutParams pwP=lp(-1,dp(54));pwP.topMargin=dp(12);content.addView(pw,pwP);
    TextView forgot=label("Forgot password?",13,BLUE,true);forgot.setGravity(Gravity.RIGHT|Gravity.CENTER_VERTICAL);
    LinearLayout.LayoutParams fp=lp(-1,dp(42));fp.topMargin=dp(4);content.addView(forgot,fp);
    forgot.setOnClickListener(v->{try{startActivity(new Intent(Intent.ACTION_VIEW,Uri.parse("https://suhasgroup.pages.dev/reset.html")));}catch(Exception ignored){}});
    TextView go=label("Login",16,"#FFFFFF",true);go.setGravity(Gravity.CENTER);go.setBackground(bg(BLUE,12));
    LinearLayout.LayoutParams goP=lp(-1,dp(52));goP.topMargin=dp(10);content.addView(go,goP);
    TextView msg=label("",13,"#B42318",false);msg.setGravity(Gravity.CENTER);msg.setPadding(2,dp(10),2,2);content.addView(msg,lp(-1,-2));
    TextView back=label("Back",13,"#667085",true);back.setGravity(Gravity.CENTER);
    LinearLayout.LayoutParams backP=lp(-1,dp(44));backP.topMargin=dp(4);content.addView(back,backP);back.setOnClickListener(v->login());
    go.setOnClickListener(v->{
      String e=em.getText().toString().trim(),pass=pw.getText().toString();
      if(e.isEmpty()||pass.isEmpty()){msg.setText("Enter your email and password.");return;}
      if(busy)return;busy=true;go.setText("Logging in…");msg.setText("");
      IO.execute(()->{
        String a="",rr="";boolean verified=false;
        for(int attempt=0;attempt<1&&a.isEmpty();attempt++){
          try{
            JSONObject data=new JSONObject();data.put("email",e);data.put("password",pass);
            JSONObject result;
            try{result=post("/auth/v1/token?grant_type=password",data,null);}
            catch(Exception first){
              JSONObject b=new JSONObject();b.put("action","login");b.put("email",e);b.put("password",pass);
              result=post("/functions/v1/net-bridge",b,null);
            }
            a=result.optString("access_token");rr=result.optString("refresh_token");
          }catch(Exception ex){a="";rr="";}
        }
        if(a.isEmpty()||rr.isEmpty()){
          // Chat server unreachable or over quota: verify the account on the always-on WorkOS/Cloudflare login.
          try{JSONObject d=new JSONObject();d.put("email",e);d.put("password",pass);
            JSONObject w=postFull("https://suhasgroup.pages.dev/sapi/auth/login",d);
            verified=!w.optString("access_token").isEmpty();}catch(Exception ignored){}
        }
        final String fa=a,fr=rr;final boolean fv=verified;
        if(!fa.isEmpty()&&!fr.isEmpty()){
          runOnUiThread(()->{token=fa;refresh=fr;email=e;session.edit().putString("access_token",fa).putString("refresh_token",fr).putString("email",e).apply();busy=false;showPage();});
        }else if(fv){
          runOnUiThread(()->{busy=false;go.setText("Login");msg.setTextColor(Color.parseColor("#067647"));msg.setText("Account verified. Chat server is busy right now, connecting automatically…");retryChatLogin(e,pass,msg,go);});
        }else{
          runOnUiThread(()->{busy=false;go.setText("Login");msg.setText("Login failed. Check your email, password and connection.");});
        }
      });
    });
    setContentView(root);
  }
  private void retryChatLogin(String e,String pass,TextView msg,TextView go){
    msg.postDelayed(()->{
      if(!msg.isAttachedToWindow()||!token.isEmpty())return;
      IO.execute(()->{try{
        JSONObject data=new JSONObject();data.put("email",e);data.put("password",pass);
        JSONObject r=post("/auth/v1/token?grant_type=password",data,null);
        String a=r.optString("access_token"),rr=r.optString("refresh_token");
        if(a.isEmpty()||rr.isEmpty())throw new Exception("none");
        runOnUiThread(()->{token=a;refresh=rr;email=e;session.edit().putString("access_token",a).putString("refresh_token",rr).putString("email",e).apply();showPage();});
      }catch(Exception ex){runOnUiThread(()->retryChatLogin(e,pass,msg,go));}});
    },45000);
  }
  private JSONObject postFull(String url,JSONObject data)throws Exception{
    HttpURLConnection c=(HttpURLConnection)new URL(url).openConnection();
    c.setRequestMethod("POST");c.setConnectTimeout(15000);c.setReadTimeout(20000);c.setDoOutput(true);
    c.setRequestProperty("Content-Type","application/json");
    try(OutputStream out=c.getOutputStream()){out.write(data.toString().getBytes(StandardCharsets.UTF_8));}
    int code=c.getResponseCode();InputStream in=code>=200&&code<300?c.getInputStream():c.getErrorStream();
    ByteArrayOutputStream bytes=new ByteArrayOutputStream();byte[] buf=new byte[4096];int n;while((n=in.read(buf))!=-1)bytes.write(buf,0,n);
    c.disconnect();if(code<200||code>=300)throw new IOException("Auth "+code);
    return new JSONObject(new String(bytes.toByteArray(),StandardCharsets.UTF_8));
  }
  private int dp(int value){return (int)(value*getResources().getDisplayMetrics().density+0.5f);}
  private JSONObject post(String path,JSONObject data,String bearer)throws Exception{
    HttpURLConnection c=(HttpURLConnection)new URL(BuildConfig.SUPABASE_URL+path).openConnection();
    c.setRequestMethod("POST");c.setConnectTimeout(15000);c.setReadTimeout(20000);c.setDoOutput(true);
    c.setRequestProperty("Content-Type","application/json");c.setRequestProperty("apikey",BuildConfig.SUPABASE_PUBLISHABLE_KEY);
    c.setRequestProperty("Authorization","Bearer "+(bearer==null?BuildConfig.SUPABASE_PUBLISHABLE_KEY:bearer));
    try(OutputStream out=c.getOutputStream()){out.write(data.toString().getBytes(StandardCharsets.UTF_8));}
    int code=c.getResponseCode();InputStream in=code>=200&&code<300?c.getInputStream():c.getErrorStream();
    ByteArrayOutputStream bytes=new ByteArrayOutputStream();byte[] buf=new byte[4096];int n;while((n=in.read(buf))!=-1)bytes.write(buf,0,n);
    String response=new String(bytes.toByteArray(),StandardCharsets.UTF_8);c.disconnect();
    if(code<200||code>=300)throw new IOException("Auth request returned "+code);
    return new JSONObject(response);
  }
  private void renewSession(){
    if(refresh.isEmpty()){session.edit().clear().apply();login();return;}
    IO.execute(()->{try{
      JSONObject b=new JSONObject();b.put("refresh_token",refresh);
      JSONObject r=post("/auth/v1/token?grant_type=refresh_token",b,null);
      String a=r.optString("access_token"),rr=r.optString("refresh_token");if(a.isEmpty()||rr.isEmpty())throw new Exception("No renewed session");
      runOnUiThread(()->{token=a;refresh=rr;session.edit().putString("access_token",a).putString("refresh_token",rr).apply();showPage();});
    }catch(Exception e){runOnUiThread(()->{session.edit().clear().apply();token="";refresh="";login();});}});
  }
  private void signOut(){
    IO.execute(()->{try{HttpURLConnection c=(HttpURLConnection)new URL(BuildConfig.SUPABASE_URL+"/auth/v1/logout").openConnection();c.setRequestMethod("POST");c.setRequestProperty("apikey",BuildConfig.SUPABASE_PUBLISHABLE_KEY);c.setRequestProperty("Authorization","Bearer "+token);c.getResponseCode();c.disconnect();}catch(Exception ignored){}
      runOnUiThread(()->{session.edit().clear().apply();token="";refresh="";email="";login();});});
  }
  @Override public void onBackPressed(){if(isMessenger()&&messengerWebView!=null&&messengerWebView.canGoBack()){messengerWebView.goBack();return;}if(!isMessenger()&&!page.equals("Home")){page="Home";showPage();}else super.onBackPressed();}
  @Override protected void onDestroy(){if(isMessenger())messengerVisible=false;stopMessengerRingbackTone();stopCallerRingtonePreview();setMessengerCallAudioMode(false);if(pendingWebPermission!=null)pendingWebPermission.deny();if(fileChooserCallback!=null)fileChooserCallback.onReceiveValue(null);if(messengerWebView!=null){messengerWebView.stopLoading();messengerWebView.setWebChromeClient(null);messengerWebView.setWebViewClient(null);messengerWebView.destroy();messengerWebView=null;}super.onDestroy();}
}
