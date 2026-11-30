package com.suhas.nativeapp;

import android.Manifest;
import android.app.Activity;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.net.Uri;
import android.os.Bundle;
import android.webkit.*;
import android.view.View;
import android.view.ViewGroup;
import android.widget.FrameLayout;
import android.widget.ProgressBar;
import android.widget.Toast;
import androidx.core.app.ActivityCompat;
import androidx.core.content.ContextCompat;

public class MainActivity extends Activity {
  private static final String HOME = "https://suhasgroup.pages.dev/social.html";
  private static final String HOST = "suhasgroup.pages.dev";
  private WebView web;
  private ProgressBar progress;
  private ValueCallback<Uri[]> uploadCallback;
  private WebChromeClient.CustomViewCallback customViewCallback;
  private View customView;
  private WebChromeClient webChrome;
  private android.webkit.PermissionRequest pendingPermission;

  @Override public void onCreate(Bundle state) {
    super.onCreate(state);
    UpdateNotifier.start(this, "suhasnet-latest", "Suhas Net");
    if (android.os.Build.VERSION.SDK_INT >= 33 && ContextCompat.checkSelfPermission(this, "android.permission.POST_NOTIFICATIONS") != PackageManager.PERMISSION_GRANTED) {
      ActivityCompat.requestPermissions(this, new String[]{"android.permission.POST_NOTIFICATIONS"}, 4104);
    }
    getWindow().setStatusBarColor(0xff082b66);
    getWindow().setNavigationBarColor(0xff082b66);
    getWindow().getDecorView().setSystemUiVisibility(0);
    FrameLayout frame = new FrameLayout(this);
    web = new WebView(this);
    progress = new ProgressBar(this, null, android.R.attr.progressBarStyleHorizontal);
    FrameLayout.LayoutParams pp = new FrameLayout.LayoutParams(-1, 5);
    frame.addView(web, new FrameLayout.LayoutParams(-1, -1));
    frame.addView(progress, pp);
    setContentView(frame);

    WebSettings s = web.getSettings();
    s.setJavaScriptEnabled(true);
    s.setDomStorageEnabled(true);
    s.setDatabaseEnabled(true);
    s.setAllowFileAccess(true);
    s.setAllowContentAccess(true);
    s.setMediaPlaybackRequiresUserGesture(false);
    s.setJavaScriptCanOpenWindowsAutomatically(true);
    s.setSupportMultipleWindows(false);
    s.setMixedContentMode(WebSettings.MIXED_CONTENT_NEVER_ALLOW);
    CookieManager.getInstance().setAcceptCookie(true);
    CookieManager.getInstance().setAcceptThirdPartyCookies(web, true);
    web.setDownloadListener((url, ua, disposition, mime, length) -> {
      try { startActivity(new Intent(Intent.ACTION_VIEW, Uri.parse(url))); }
      catch (Exception e) { Toast.makeText(this, "Cannot open download", Toast.LENGTH_SHORT).show(); }
    });
    web.setWebViewClient(new WebViewClient() {
      @Override public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest req) {
        Uri u = req.getUrl();
        if ("https".equalsIgnoreCase(u.getScheme()) && HOST.equalsIgnoreCase(u.getHost())) return false;
        try { startActivity(new Intent(Intent.ACTION_VIEW, u)); } catch (Exception ignored) {}
        return true;
      }
      @Override public void onPageFinished(WebView view, String url) {
        CookieManager.getInstance().flush();
        progress.setVisibility(View.GONE);
      }
      @Override public void onReceivedError(WebView view, WebResourceRequest req, WebResourceError error) {
        if (req.isForMainFrame()) Toast.makeText(MainActivity.this, "Page load failed. Check internet and retry.", Toast.LENGTH_LONG).show();
      }
    });
    webChrome = new WebChromeClient() {
      @Override public void onProgressChanged(WebView view, int value) {
        progress.setProgress(value);
        progress.setVisibility(value >= 100 ? View.GONE : View.VISIBLE);
      }
      @Override public boolean onShowFileChooser(WebView view, ValueCallback<Uri[]> callback, FileChooserParams params) {
        if (uploadCallback != null) uploadCallback.onReceiveValue(null);
        uploadCallback = callback;
        try { startActivityForResult(params.createIntent(), 4102); return true; }
        catch (Exception e) { uploadCallback = null; return false; }
      }
      @Override public void onPermissionRequest(PermissionRequest request) {
        boolean needsCamera = false, needsMic = false;
        for (String r : request.getResources()) {
          if (PermissionRequest.RESOURCE_VIDEO_CAPTURE.equals(r)) needsCamera = true;
          if (PermissionRequest.RESOURCE_AUDIO_CAPTURE.equals(r)) needsMic = true;
        }
        boolean cameraOk = !needsCamera || ContextCompat.checkSelfPermission(MainActivity.this, Manifest.permission.CAMERA) == PackageManager.PERMISSION_GRANTED;
        boolean micOk = !needsMic || ContextCompat.checkSelfPermission(MainActivity.this, Manifest.permission.RECORD_AUDIO) == PackageManager.PERMISSION_GRANTED;
        if (cameraOk && micOk) request.grant(request.getResources());
        else {
          pendingPermission = request;
          java.util.ArrayList<String> asks = new java.util.ArrayList<>();
          if (needsCamera && !cameraOk) asks.add(Manifest.permission.CAMERA);
          if (needsMic && !micOk) asks.add(Manifest.permission.RECORD_AUDIO);
          ActivityCompat.requestPermissions(MainActivity.this, asks.toArray(new String[0]), 4103);
        }
      }
      @Override public void onShowCustomView(View view, CustomViewCallback callback) {
        if (customView != null) { callback.onCustomViewHidden(); return; }
        customView = view; customViewCallback = callback;
        ((FrameLayout)getWindow().getDecorView()).addView(view, new FrameLayout.LayoutParams(-1,-1));
      }
      @Override public void onHideCustomView() {
        if (customView == null) return;
        ((FrameLayout)getWindow().getDecorView()).removeView(customView);
        customView = null;
        if (customViewCallback != null) customViewCallback.onCustomViewHidden();
      }
    };
    web.setWebChromeClient(webChrome);
    if (state == null) web.loadUrl(HOME); else web.restoreState(state);
  }

  @Override public void onRequestPermissionsResult(int requestCode, String[] permissions, int[] results) {
    super.onRequestPermissionsResult(requestCode, permissions, results);
    if (requestCode == 4103 && pendingPermission != null) {
      boolean ok = true;
      for (int result : results) if (result != PackageManager.PERMISSION_GRANTED) ok = false;
      if (ok) pendingPermission.grant(pendingPermission.getResources()); else pendingPermission.deny();
      pendingPermission = null;
    }
  }
  @Override protected void onActivityResult(int requestCode, int resultCode, Intent data) {
    super.onActivityResult(requestCode, resultCode, data);
    if (requestCode == 4102 && uploadCallback != null) {
      Uri[] result = WebChromeClient.FileChooserParams.parseResult(resultCode, data);
      uploadCallback.onReceiveValue(result); uploadCallback = null;
    }
  }
  @Override protected void onSaveInstanceState(Bundle out) { web.saveState(out); super.onSaveInstanceState(out); }
  @Override public void onBackPressed() {
    if (customView != null) { webChrome.onHideCustomView(); return; }
    if (web != null && web.canGoBack()) web.goBack(); else super.onBackPressed();
  }
  @Override protected void onDestroy() { if (web != null) { web.stopLoading(); web.destroy(); } super.onDestroy(); }
}