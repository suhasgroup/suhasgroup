package com.suhas.nativeapp;

import android.app.Activity;
import android.os.Bundle;
import android.Manifest;
import android.content.Intent;
import android.content.ActivityNotFoundException;
import android.content.ClipData;
import android.content.pm.PackageManager;
import android.graphics.Color;
import android.view.View;
import android.net.Uri;
import android.webkit.*;
import android.net.http.SslError;
import android.widget.Toast;

public class MainActivity extends Activity {
  private static final String BASE_URL="https://suhasgroup.pages.dev/social-legacy.html";
  private static final String TRUSTED_HOST="suhasgroup.pages.dev";
  private static final int MEDIA_PERMISSION_REQUEST=711;
  private static final int FILE_CHOOSER_REQUEST=712;
  private WebView webView;
  private PermissionRequest pendingWebPermission;
  private ValueCallback<Uri[]> fileChooserCallback;

  @Override public void onCreate(Bundle state){
    super.onCreate(state);
    getWindow().setStatusBarColor(Color.rgb(11,46,104));
    getWindow().setNavigationBarColor(Color.WHITE);
    getWindow().getDecorView().setSystemUiVisibility(View.SYSTEM_UI_FLAG_LIGHT_NAVIGATION_BAR);
    UpdateNotifier.start(this,"suhasnet-latest",BuildConfig.APP_NAME);
    requestUpdateNotifications();
    createWebView();
    webView.loadUrl(profileUrl(getIntent()));
  }

  private void requestUpdateNotifications(){
    if(android.os.Build.VERSION.SDK_INT>=33 &&
       checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS)!=PackageManager.PERMISSION_GRANTED){
      requestPermissions(new String[]{Manifest.permission.POST_NOTIFICATIONS},703);
    }
  }

  private void createWebView(){
    webView=new WebView(this);
    webView.setBackgroundColor(Color.WHITE);
    WebSettings settings=webView.getSettings();
    settings.setJavaScriptEnabled(true);
    settings.setDomStorageEnabled(true);
    settings.setDatabaseEnabled(true);
    settings.setMediaPlaybackRequiresUserGesture(false);
    settings.setAllowFileAccess(false);
    settings.setAllowContentAccess(true);
    settings.setSupportMultipleWindows(false);
    settings.setMixedContentMode(WebSettings.MIXED_CONTENT_NEVER_ALLOW);
    settings.setUserAgentString(settings.getUserAgentString()+" SuhasNetNative/1.0 SuhasGroupApp");
    webView.addJavascriptInterface(new NativeNetBridge(),"SuhasNative");
    webView.setWebViewClient(new WebViewClient(){
      @Override public boolean shouldOverrideUrlLoading(WebView v,WebResourceRequest r){return routeUrl(r.getUrl());}
      @Override public boolean shouldOverrideUrlLoading(WebView v,String url){return routeUrl(Uri.parse(url));}
      @Override public void onReceivedSslError(WebView v,SslErrorHandler h,SslError e){h.cancel();}
      @Override public void onReceivedError(WebView v,WebResourceRequest r,WebResourceError e){
        if(r.isForMainFrame())runOnUiThread(()->Toast.makeText(MainActivity.this,"Suhas Net connection failed. Check your internet and retry.",Toast.LENGTH_LONG).show());
      }
    });
    webView.setWebChromeClient(new WebChromeClient(){
      @Override public void onPermissionRequest(PermissionRequest r){runOnUiThread(()->requestWebPermission(r));}
      @Override public boolean onShowFileChooser(WebView v,ValueCallback<Uri[]> cb,FileChooserParams params){
        if(fileChooserCallback!=null)fileChooserCallback.onReceiveValue(null);
        fileChooserCallback=cb;
        Intent pick=new Intent(Intent.ACTION_OPEN_DOCUMENT);
        pick.addCategory(Intent.CATEGORY_OPENABLE);
        pick.setType("*/*");
        pick.putExtra(Intent.EXTRA_ALLOW_MULTIPLE,true);
        try{startActivityForResult(pick,FILE_CHOOSER_REQUEST);return true;}
        catch(ActivityNotFoundException e){fileChooserCallback=null;return false;}
      }
    });
    setContentView(webView);
  }

  private boolean routeUrl(Uri uri){
    String scheme=uri.getScheme()==null?"":uri.getScheme().toLowerCase();
    if(scheme.equals("http")||scheme.equals("https")){
      String host=uri.getHost()==null?"":uri.getHost().toLowerCase();
      if(host.equals(TRUSTED_HOST)||host.endsWith(".supabase.co")||host.equals("cdn.jsdelivr.net")||
         host.equals("unpkg.com")||host.equals("fonts.googleapis.com")||host.equals("fonts.gstatic.com"))return false;
    }else if(scheme.equals("about")||scheme.equals("blob")||scheme.equals("data"))return false;
    try{startActivity(new Intent(Intent.ACTION_VIEW,uri));}catch(Exception ignored){}
    return true;
  }

  private void requestWebPermission(PermissionRequest request){
    if(request==null)return;
    Uri origin=request.getOrigin();
    if(origin==null||!TRUSTED_HOST.equalsIgnoreCase(origin.getHost())){request.deny();return;}
    boolean camera=false,microphone=false;
    for(String resource:request.getResources()){
      if(PermissionRequest.RESOURCE_VIDEO_CAPTURE.equals(resource))camera=true;
      if(PermissionRequest.RESOURCE_AUDIO_CAPTURE.equals(resource))microphone=true;
    }
    if(!camera&&!microphone){request.deny();return;}
    java.util.ArrayList<String> missing=new java.util.ArrayList<>();
    if(camera&&checkSelfPermission(Manifest.permission.CAMERA)!=PackageManager.PERMISSION_GRANTED)missing.add(Manifest.permission.CAMERA);
    if(microphone&&checkSelfPermission(Manifest.permission.RECORD_AUDIO)!=PackageManager.PERMISSION_GRANTED)missing.add(Manifest.permission.RECORD_AUDIO);
    if(missing.isEmpty()){grantWebResources(request);return;}
    if(pendingWebPermission!=null)pendingWebPermission.deny();
    pendingWebPermission=request;
    requestPermissions(missing.toArray(new String[0]),MEDIA_PERMISSION_REQUEST);
  }

  private void grantWebResources(PermissionRequest request){
    java.util.ArrayList<String> granted=new java.util.ArrayList<>();
    for(String resource:request.getResources()){
      if(PermissionRequest.RESOURCE_VIDEO_CAPTURE.equals(resource)&&checkSelfPermission(Manifest.permission.CAMERA)==PackageManager.PERMISSION_GRANTED)granted.add(resource);
      if(PermissionRequest.RESOURCE_AUDIO_CAPTURE.equals(resource)&&checkSelfPermission(Manifest.permission.RECORD_AUDIO)==PackageManager.PERMISSION_GRANTED)granted.add(resource);
    }
    if(granted.isEmpty())request.deny();else request.grant(granted.toArray(new String[0]));
  }

  private String profileUrl(Intent intent){
    Uri data=intent==null?null:intent.getData();
    if(data!=null&&"suhasnet".equalsIgnoreCase(data.getScheme())&&"profile".equalsIgnoreCase(data.getHost())){
      String uid=data.getLastPathSegment();
      if(validUid(uid))return BASE_URL+"#/in/"+uid;
    }
    return BASE_URL;
  }

  private boolean validUid(String uid){return uid!=null&&uid.matches("(?i)[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}");}

  private final class NativeNetBridge {
    @JavascriptInterface public void openMessengerCall(String uid,String type){
      if(!validUid(uid))return;
      String mode="video".equalsIgnoreCase(type)?"video":"audio";
      runOnUiThread(()->{
        Uri link=Uri.parse("suhasmessenger://call/"+uid+"?type="+mode);
        Intent open=new Intent(Intent.ACTION_VIEW,link);
        open.setPackage(BuildConfig.PEER_APP_ID);
        try{startActivity(open);}
        catch(ActivityNotFoundException e){Toast.makeText(MainActivity.this,"Install or update SUHAS Messenger Native to place calls.",Toast.LENGTH_LONG).show();}
      });
    }
  }

  @Override protected void onNewIntent(Intent intent){
    super.onNewIntent(intent);
    setIntent(intent);
    if(webView!=null)webView.loadUrl(profileUrl(intent));
  }

  @Override public void onRequestPermissionsResult(int code,String[] permissions,int[] grants){
    super.onRequestPermissionsResult(code,permissions,grants);
    if(code==MEDIA_PERMISSION_REQUEST&&pendingWebPermission!=null){
      PermissionRequest request=pendingWebPermission;pendingWebPermission=null;grantWebResources(request);
    }
  }

  @Override protected void onActivityResult(int code,int result,Intent data){
    super.onActivityResult(code,result,data);
    if(code==FILE_CHOOSER_REQUEST&&fileChooserCallback!=null){
      Uri[] selected=null;
      if(result==RESULT_OK&&data!=null){
        if(data.getClipData()!=null){
          ClipData clips=data.getClipData();selected=new Uri[clips.getItemCount()];
          for(int i=0;i<clips.getItemCount();i++)selected[i]=clips.getItemAt(i).getUri();
        }else if(data.getData()!=null)selected=new Uri[]{data.getData()};
      }
      fileChooserCallback.onReceiveValue(selected);fileChooserCallback=null;
    }
  }

  @Override public void onBackPressed(){
    if(webView!=null&&webView.canGoBack())webView.goBack();else super.onBackPressed();
  }
}