package com.suhas.nativeapp;

import android.app.*;
import android.os.*;
import android.graphics.Color;
import android.graphics.Typeface;
import android.graphics.drawable.GradientDrawable;
import android.view.*;
import android.widget.*;
import androidx.swiperefreshlayout.widget.SwipeRefreshLayout;
import android.Manifest;
import android.content.Intent;
import android.content.ActivityNotFoundException;
import android.content.ClipData;
import android.content.pm.PackageManager;
import android.net.Uri;
import android.webkit.*;
import android.net.http.SslError;
import androidx.security.crypto.EncryptedSharedPreferences;
import androidx.security.crypto.MasterKey;
import org.json.JSONObject;
import java.io.*;
import java.net.*;
import java.nio.charset.StandardCharsets;
import java.util.concurrent.*;

public class MainActivity extends Activity {
  private static final String BLUE="#0B2E68", YELLOW="#FFD629", BG="#F3F5F8";
  private static final String NET_NATIVE_URL="https://suhasgroup.pages.dev/suhasnet-web";
  private static final String TRUSTED_HOST="suhasgroup.pages.dev";
  private static final ExecutorService IO=Executors.newSingleThreadExecutor();
  private android.content.SharedPreferences session;
  private LinearLayout root, body, nav;
  private String token="", refresh="", email="", page="Home";
  private boolean busy=false;
  private WebView messengerWebView;
  private SwipeRefreshLayout netSwipeRefresh;
  private final Handler refreshHandler=new Handler(Looper.getMainLooper());
  private Runnable refreshStopper;
  private PermissionRequest pendingWebPermission;
  private ValueCallback<Uri[]> fileChooserCallback;
  private static final int MEDIA_PERMISSION_REQUEST=711;
  private static final int FILE_CHOOSER_REQUEST=712;
  private boolean isMessenger(){return "messenger".equals(BuildConfig.APP_KIND);}
  private String appName(){return BuildConfig.APP_NAME;}

  @Override public void onCreate(Bundle b){
    super.onCreate(b);
    getWindow().setStatusBarColor(Color.parseColor(BLUE));
    getWindow().setNavigationBarColor(Color.WHITE);
    getWindow().getDecorView().setSystemUiVisibility(View.SYSTEM_UI_FLAG_LIGHT_NAVIGATION_BAR);
    UpdateNotifier.start(this,isMessenger()?"suhasmessenger-latest":"suhasnet-latest",appName());
    requestUpdateNotifications();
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
    token=session.getString("access_token",""); refresh=session.getString("refresh_token",""); email=session.getString("email","");
    if(token.isEmpty()||refresh.isEmpty()) login(); else renewSession();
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
    showNet();
  }
  private void showMessenger(){
    frame(appName(),false);
    card("Chats","Your existing conversations will be connected to the native chat list.","Open chats",()->info("Chats","Native conversation and Supabase Realtime adapter is in progress."));
    card("People","Find your Suhas Net contacts.","Find people",()->info("People","Native people search is in the next migration stage."));
    card("Calls","Audio and video calling.","Calls",()->info("Calls","Native WebRTC calling is not connected yet."));
    card("Account",email,"Sign out",()->signOut());
  }
  private void showNet(){
    root=col();root.setBackgroundColor(Color.WHITE);
    netSwipeRefresh=new SwipeRefreshLayout(this);netSwipeRefresh.setColorSchemeColors(Color.parseColor(BLUE),Color.parseColor(YELLOW));netSwipeRefresh.setDistanceToTriggerSync(Math.round(72*getResources().getDisplayMetrics().density));netSwipeRefresh.setProgressViewOffset(false,0,Math.round(56*getResources().getDisplayMetrics().density));
    netSwipeRefresh.setOnChildScrollUpCallback((parent,child)->messengerWebView!=null&&messengerWebView.getScrollY()>0);
    netSwipeRefresh.setOnRefreshListener(()->{if(messengerWebView==null){finishNetRefresh();return;}if(refreshStopper!=null)refreshHandler.removeCallbacks(refreshStopper);netSwipeRefresh.setRefreshing(true);refreshStopper=this::finishNetRefresh;refreshHandler.postDelayed(refreshStopper,12000);messengerWebView.evaluateJavascript("(function(){if(window.SuhasNetNativeRefresh){window.SuhasNetNativeRefresh();return 'spa';}window.location.reload();return 'reload';})()",null);});
    messengerWebView=new WebView(this);messengerWebView.setBackgroundColor(Color.WHITE);messengerWebView.setOverScrollMode(View.OVER_SCROLL_NEVER);
    WebSettings settings=messengerWebView.getSettings();settings.setJavaScriptEnabled(true);settings.setDomStorageEnabled(true);settings.setDatabaseEnabled(true);settings.setMediaPlaybackRequiresUserGesture(false);settings.setAllowFileAccess(false);settings.setAllowContentAccess(true);settings.setSupportMultipleWindows(false);settings.setMixedContentMode(WebSettings.MIXED_CONTENT_NEVER_ALLOW);
    settings.setUserAgentString(settings.getUserAgentString()+" SuhasNetNative/1.0 SuhasGroupApp");messengerWebView.addJavascriptInterface(new NativeNetBridge(),"SuhasNative");
    messengerWebView.setWebViewClient(new WebViewClient(){
      @Override public boolean shouldOverrideUrlLoading(WebView v,WebResourceRequest r){return routeMessengerUrl(r.getUrl());}
      @Override public boolean shouldOverrideUrlLoading(WebView v,String u){return routeMessengerUrl(Uri.parse(u));}
      @Override public void onPageFinished(WebView v,String url){super.onPageFinished(v,url);if(netSwipeRefresh!=null&&netSwipeRefresh.isRefreshing())finishNetRefresh();}
      @Override public void onReceivedSslError(WebView v,SslErrorHandler h,SslError e){h.cancel();finishNetRefresh();}
      @Override public void onReceivedError(WebView v,WebResourceRequest r,WebResourceError e){if(r.isForMainFrame()){finishNetRefresh();runOnUiThread(()->Toast.makeText(MainActivity.this,"Suhas Net connection failed. Check your internet and retry.",Toast.LENGTH_LONG).show());}}
      @Override public void onReceivedHttpError(WebView v,WebResourceRequest r,android.webkit.WebResourceResponse response){if(r.isForMainFrame()&&response.getStatusCode()>=400)finishNetRefresh();}
    });
    messengerWebView.setWebChromeClient(new WebChromeClient(){
      @Override public void onPermissionRequest(PermissionRequest r){runOnUiThread(()->requestMessengerPermission(r));}
      @Override public boolean onShowFileChooser(WebView v,ValueCallback<Uri[]> cb,FileChooserParams p){
        if(fileChooserCallback!=null)fileChooserCallback.onReceiveValue(null);fileChooserCallback=cb;
        Intent i=new Intent(Intent.ACTION_OPEN_DOCUMENT);i.addCategory(Intent.CATEGORY_OPENABLE);i.setType("*/*");i.putExtra(Intent.EXTRA_ALLOW_MULTIPLE,true);
        try{startActivityForResult(i,FILE_CHOOSER_REQUEST);return true;}catch(ActivityNotFoundException e){fileChooserCallback=null;return false;}
      }
    });
    netSwipeRefresh.addView(messengerWebView,new SwipeRefreshLayout.LayoutParams(-1,-1));root.addView(netSwipeRefresh,new LinearLayout.LayoutParams(-1,0,1));setContentView(root);messengerWebView.loadUrl(netLaunchUrl(getIntent()));
  }
  private void finishNetRefresh(){if(refreshStopper!=null){refreshHandler.removeCallbacks(refreshStopper);refreshStopper=null;}if(netSwipeRefresh!=null&&netSwipeRefresh.isRefreshing())netSwipeRefresh.setRefreshing(false);}
  private boolean routeMessengerUrl(Uri u){
    String scheme=u.getScheme()==null?"":u.getScheme().toLowerCase();
    if(scheme.equals("http")||scheme.equals("https")){
      String h=u.getHost()==null?"":u.getHost().toLowerCase();
      if(h.equals(TRUSTED_HOST)||h.endsWith(".supabase.co")||h.equals("cdn.jsdelivr.net")||h.equals("unpkg.com")||h.equals("fonts.googleapis.com")||h.equals("fonts.gstatic.com"))return false;
    }else if(scheme.equals("about")||scheme.equals("blob")||scheme.equals("data"))return false;
    try{startActivity(new Intent(Intent.ACTION_VIEW,u));}catch(Exception ignored){}
    return true;
  }
  private void requestMessengerPermission(PermissionRequest r){
    if(r==null)return;Uri o=r.getOrigin();if(o==null||!TRUSTED_HOST.equalsIgnoreCase(o.getHost())){r.deny();return;}
    boolean cam=false,mic=false;for(String x:r.getResources()){if(PermissionRequest.RESOURCE_VIDEO_CAPTURE.equals(x))cam=true;if(PermissionRequest.RESOURCE_AUDIO_CAPTURE.equals(x))mic=true;}
    if(!cam&&!mic){r.deny();return;}
    java.util.ArrayList<String> missing=new java.util.ArrayList<>();
    if(cam&&checkSelfPermission(Manifest.permission.CAMERA)!=PackageManager.PERMISSION_GRANTED)missing.add(Manifest.permission.CAMERA);
    if(mic&&checkSelfPermission(Manifest.permission.RECORD_AUDIO)!=PackageManager.PERMISSION_GRANTED)missing.add(Manifest.permission.RECORD_AUDIO);
    if(missing.isEmpty()){grantMessengerResources(r);return;}
    if(pendingWebPermission!=null)pendingWebPermission.deny();pendingWebPermission=r;requestPermissions(missing.toArray(new String[0]),MEDIA_PERMISSION_REQUEST);
  }
  private void grantMessengerResources(PermissionRequest r){
    java.util.ArrayList<String> a=new java.util.ArrayList<>();
    for(String x:r.getResources()){
      if(PermissionRequest.RESOURCE_VIDEO_CAPTURE.equals(x)&&checkSelfPermission(Manifest.permission.CAMERA)==PackageManager.PERMISSION_GRANTED)a.add(x);
      if(PermissionRequest.RESOURCE_AUDIO_CAPTURE.equals(x)&&checkSelfPermission(Manifest.permission.RECORD_AUDIO)==PackageManager.PERMISSION_GRANTED)a.add(x);
    }
    if(a.isEmpty())r.deny();else r.grant(a.toArray(new String[0]));
  }
  @Override public void onRequestPermissionsResult(int code,String[] p,int[] g){
    super.onRequestPermissionsResult(code,p,g);
    if(code==713){getSharedPreferences("suhas_update_permission",MODE_PRIVATE).edit().putBoolean("requested",true).apply();return;}if(code==MEDIA_PERMISSION_REQUEST&&pendingWebPermission!=null){PermissionRequest r=pendingWebPermission;pendingWebPermission=null;grantMessengerResources(r);}
  }
  @Override protected void onActivityResult(int code,int result,Intent data){
    super.onActivityResult(code,result,data);
    if(code==FILE_CHOOSER_REQUEST&&fileChooserCallback!=null){
      Uri[] out=null;
      if(result==RESULT_OK&&data!=null){
        if(data.getClipData()!=null){ClipData clips=data.getClipData();out=new Uri[clips.getItemCount()];for(int i=0;i<clips.getItemCount();i++)out[i]=clips.getItemAt(i).getUri();}
        else if(data.getData()!=null)out=new Uri[]{data.getData()};
      }
      fileChooserCallback.onReceiveValue(out);fileChooserCallback=null;
    }
  }

  private String netLaunchUrl(Intent intent){
    Uri data=intent==null?null:intent.getData();
    if(data!=null&&"suhasnet".equalsIgnoreCase(data.getScheme())&&"profile".equalsIgnoreCase(data.getHost())){
      String uid=data.getLastPathSegment();if(validHandoffUid(uid))return NET_NATIVE_URL+"#/in/"+uid;
    }
    return NET_NATIVE_URL;
  }
  private boolean validHandoffUid(String uid){return uid!=null&&uid.matches("(?i)[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}");}
  private final class NativeNetBridge{
    @JavascriptInterface public String getSessionJson(){try{JSONObject o=new JSONObject();o.put("access_token",token);o.put("refresh_token",refresh);o.put("email",email);return o.toString();}catch(Exception e){return "{}";}}
    @JavascriptInterface public void updateSession(String access,String refreshToken,String userEmail){if(access==null||access.isEmpty()||refreshToken==null||refreshToken.isEmpty())return;runOnUiThread(()->{token=access;refresh=refreshToken;if(userEmail!=null&&!userEmail.isEmpty())email=userEmail;if(session!=null)session.edit().putString("access_token",token).putString("refresh_token",refresh).putString("email",email).apply();});}
    @JavascriptInterface public void logout(){runOnUiThread(()->signOut());}
    @JavascriptInterface public void refreshComplete(){runOnUiThread(()->finishNetRefresh());}
    @JavascriptInterface public void openMessengerCall(String uid,String type){if(!validHandoffUid(uid))return;String mode="video".equalsIgnoreCase(type)?"video":"audio";runOnUiThread(()->{Intent open=new Intent(Intent.ACTION_VIEW,Uri.parse("suhasmessenger://call/"+uid+"?type="+mode));open.setPackage(BuildConfig.PEER_APP_ID);try{startActivity(open);}catch(ActivityNotFoundException e){Toast.makeText(MainActivity.this,"Install or update SUHAS Messenger Native to place calls.",Toast.LENGTH_LONG).show();}});}
    @JavascriptInterface public void openMessengerChat(String uid){if(!validHandoffUid(uid))return;runOnUiThread(()->{Intent open=new Intent(Intent.ACTION_VIEW,Uri.parse("suhasmessenger://chat/"+uid));open.setPackage(BuildConfig.PEER_APP_ID);try{startActivity(open);}catch(ActivityNotFoundException e){Toast.makeText(MainActivity.this,"Install SUHAS Messenger to message this person.",Toast.LENGTH_LONG).show();}});}
  }
  @Override protected void onNewIntent(Intent intent){super.onNewIntent(intent);setIntent(intent);if(!isMessenger()&&messengerWebView!=null)messengerWebView.loadUrl(netLaunchUrl(intent));}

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
    frame(appName(),false);body.addView(label("Welcome back",26,BLUE,true));
    body.addView(label("Sign in to continue to "+appName()+".",14,"#667085",false));
    EditText em=new EditText(this);em.setHint("Email address");em.setSingleLine(true);em.setInputType(33);em.setPadding(14,4,14,4);em.setBackground(bg("#FFFFFF",12));
    LinearLayout.LayoutParams p=lp(-1,54);p.topMargin=22;body.addView(em,p);
    EditText pw=new EditText(this);pw.setHint("Password");pw.setSingleLine(true);pw.setInputType(129);pw.setPadding(14,4,14,4);pw.setBackground(bg("#FFFFFF",12));
    LinearLayout.LayoutParams q=lp(-1,54);q.topMargin=12;body.addView(pw,q);
    TextView go=label("Sign In",16,"#FFFFFF",true);go.setGravity(Gravity.CENTER);go.setBackground(bg(BLUE,12));
    LinearLayout.LayoutParams r=lp(-1,52);r.topMargin=18;body.addView(go,r);
    TextView msg=label("",13,"#B42318",false);msg.setPadding(2,12,2,2);body.addView(msg);
    go.setOnClickListener(v->{
      String e=em.getText().toString().trim(),pass=pw.getText().toString();
      if(e.isEmpty()||pass.isEmpty()){msg.setText("Enter your email and password.");return;}
      if(busy)return;busy=true;go.setText("Signing in…");msg.setText("");
      IO.execute(()->{try{
        JSONObject data=new JSONObject();data.put("email",e);data.put("password",pass);
        JSONObject result=post("/auth/v1/token?grant_type=password",data,null);
        String a=result.optString("access_token"),rr=result.optString("refresh_token");
        if(a.isEmpty()||rr.isEmpty())throw new Exception("No session returned");
        runOnUiThread(()->{token=a;refresh=rr;email=e;session.edit().putString("access_token",a).putString("refresh_token",rr).putString("email",e).apply();busy=false;showPage();});
      }catch(Exception ex){runOnUiThread(()->{busy=false;go.setText("Sign In");msg.setText("Sign in failed. Check your email, password and connection.");});}});
    });
  }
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
  @Override public void onBackPressed(){if(messengerWebView!=null&&messengerWebView.canGoBack())messengerWebView.goBack();else super.onBackPressed();}
}
