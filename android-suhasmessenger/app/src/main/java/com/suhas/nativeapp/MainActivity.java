package com.suhas.nativeapp;

import android.Manifest;
import android.app.Activity;
import android.content.ActivityNotFoundException;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.graphics.Color;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.view.View;
import android.webkit.PermissionRequest;
import android.webkit.SslErrorHandler;
import android.webkit.ValueCallback;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceRequest;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.webkit.WebResourceError;
import android.webkit.SslError;
import android.widget.FrameLayout;
import android.widget.ProgressBar;
import android.widget.Toast;
import android.graphics.Bitmap;

public class MainActivity extends Activity {
  private static final int MEDIA_PERMISSION_REQUEST = 701;
  private static final int FILE_CHOOSER_REQUEST = 702;
  private static final String MESSENGER_URL = "https://suhasgroup.pages.dev/messenger.html";
  private static final String TRUSTED_HOST = "suhasgroup.pages.dev";

  private WebView webView;
  private ProgressBar progress;
  private ValueCallback<Uri[]> fileCallback;
  private PermissionRequest pendingPermissionRequest;

  @Override public void onCreate(Bundle state) {
    super.onCreate(state);
    getWindow().setStatusBarColor(Color.WHITE);
    getWindow().setNavigationBarColor(Color.WHITE);
    getWindow().getDecorView().setSystemUiVisibility(
      View.SYSTEM_UI_FLAG_LIGHT_STATUS_BAR | View.SYSTEM_UI_FLAG_LIGHT_NAVIGATION_BAR
    );
    UpdateNotifier.start(this, "suhasmessenger-latest", "Suhas Messenger");

    FrameLayout frame = new FrameLayout(this);
    frame.setBackgroundColor(Color.WHITE);
    webView = new WebView(this);
    WebSettings settings = webView.getSettings();
    settings.setJavaScriptEnabled(true);
    settings.setDomStorageEnabled(true);
    settings.setDatabaseEnabled(true);
    settings.setMediaPlaybackRequiresUserGesture(false);
    settings.setAllowFileAccess(false);
    settings.setAllowContentAccess(true);
    settings.setSupportMultipleWindows(false);
    settings.setJavaScriptCanOpenWindowsAutomatically(false);
    settings.setMixedContentMode(WebSettings.MIXED_CONTENT_NEVER_ALLOW);
    settings.setUserAgentString(settings.getUserAgentString() + " SuhasMessengerNative/2.0");
    webView.setOverScrollMode(View.OVER_SCROLL_NEVER);
    webView.setBackgroundColor(Color.WHITE);

    progress = new ProgressBar(this, null, android.R.attr.progressBarStyleHorizontal);
    progress.setMax(100);
    FrameLayout.LayoutParams progressParams = new FrameLayout.LayoutParams(
      FrameLayout.LayoutParams.MATCH_PARENT, dp(3)
    );
    frame.addView(webView, new FrameLayout.LayoutParams(-1, -1));
    frame.addView(progress, progressParams);
    setContentView(frame);

    webView.setWebViewClient(new WebViewClient() {
      @Override public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
        return routeUrl(request.getUrl());
      }
      @Override public boolean shouldOverrideUrlLoading(WebView view, String url) {
        return routeUrl(Uri.parse(url));
      }
      @Override public void onPageStarted(WebView view, String url, Bitmap favicon) {
        progress.setVisibility(View.VISIBLE);
        progress.setProgress(8);
      }
      @Override public void onPageFinished(WebView view, String url) {
        progress.setProgress(100);
        progress.postDelayed(() -> progress.setVisibility(View.GONE), 180);
      }
      @Override public void onReceivedSslError(WebView view, SslErrorHandler handler, SslError error) {
        handler.cancel();
      }
      @Override public void onReceivedError(WebView view, WebResourceRequest request, WebResourceError error) {
        if (request.isForMainFrame()) {
          Toast.makeText(MainActivity.this, "Connection problem. Please check your internet and retry.", Toast.LENGTH_LONG).show();
        }
      }
    });

    webView.setWebChromeClient(new WebChromeClient() {
      @Override public void onProgressChanged(WebView view, int value) {
        progress.setProgress(value);
        if (value >= 100) progress.setVisibility(View.GONE);
        else progress.setVisibility(View.VISIBLE);
      }

      @Override public void onPermissionRequest(PermissionRequest request) {
        runOnUiThread(() -> handleWebPermission(request));
      }

      @Override public boolean onShowFileChooser(WebView view, ValueCallback<Uri[]> callback, FileChooserParams params) {
        if (fileCallback != null) fileCallback.onReceiveValue(null);
        fileCallback = callback;
        Intent intent = new Intent(Intent.ACTION_OPEN_DOCUMENT);
        intent.addCategory(Intent.CATEGORY_OPENABLE);
        intent.setType("*/*");
        intent.putExtra(Intent.EXTRA_ALLOW_MULTIPLE, true);
        try {
          startActivityForResult(intent, FILE_CHOOSER_REQUEST);
          return true;
        } catch (ActivityNotFoundException error) {
          fileCallback = null;
          Toast.makeText(MainActivity.this, "No file picker is available on this device.", Toast.LENGTH_SHORT).show();
          return false;
        }
      }
    });

    if (state == null) webView.loadUrl(MESSENGER_URL);
    else webView.restoreState(state);
  }

  private int dp(int value) {
    return Math.round(value * getResources().getDisplayMetrics().density);
  }

  private boolean routeUrl(Uri uri) {
    String scheme = uri.getScheme() == null ? "" : uri.getScheme().toLowerCase();
    if ("http".equals(scheme) || "https".equals(scheme)) {
      String host = uri.getHost() == null ? "" : uri.getHost().toLowerCase();
      if (host.equals(TRUSTED_HOST) || host.endsWith(".supabase.co") ||
          host.equals("cdn.jsdelivr.net") || host.equals("unpkg.com") ||
          host.equals("fonts.googleapis.com") || host.equals("fonts.gstatic.com")) return false;
      try { startActivity(new Intent(Intent.ACTION_VIEW, uri)); }
      catch (ActivityNotFoundException ignored) {}
      return true;
    }
    if ("about".equals(scheme) || "blob".equals(scheme) || "data".equals(scheme)) return false;
    try { startActivity(new Intent(Intent.ACTION_VIEW, uri)); }
    catch (Exception ignored) {}
    return true;
  }

  private void handleWebPermission(PermissionRequest request) {
    if (request == null) return;
    Uri origin = request.getOrigin();
    if (origin == null || !TRUSTED_HOST.equalsIgnoreCase(origin.getHost())) {
      request.deny();
      return;
    }
    boolean needsCamera = false, needsMic = false;
    for (String resource : request.getResources()) {
      if (PermissionRequest.RESOURCE_VIDEO_CAPTURE.equals(resource)) needsCamera = true;
      if (PermissionRequest.RESOURCE_AUDIO_CAPTURE.equals(resource)) needsMic = true;
    }
    if (!needsCamera && !needsMic) {
      request.deny();
      return;
    }
    java.util.ArrayList<String> missing = new java.util.ArrayList<>();
    if (needsCamera && checkSelfPermission(Manifest.permission.CAMERA) != PackageManager.PERMISSION_GRANTED)
      missing.add(Manifest.permission.CAMERA);
    if (needsMic && checkSelfPermission(Manifest.permission.RECORD_AUDIO) != PackageManager.PERMISSION_GRANTED)
      missing.add(Manifest.permission.RECORD_AUDIO);
    if (missing.isEmpty()) {
      grantRequestedResources(request);
      return;
    }
    if (pendingPermissionRequest != null) pendingPermissionRequest.deny();
    pendingPermissionRequest = request;
    requestPermissions(missing.toArray(new String[0]), MEDIA_PERMISSION_REQUEST);
  }

  private void grantRequestedResources(PermissionRequest request) {
    java.util.ArrayList<String> allowed = new java.util.ArrayList<>();
    for (String resource : request.getResources()) {
      if (PermissionRequest.RESOURCE_VIDEO_CAPTURE.equals(resource) &&
          checkSelfPermission(Manifest.permission.CAMERA) == PackageManager.PERMISSION_GRANTED) allowed.add(resource);
      if (PermissionRequest.RESOURCE_AUDIO_CAPTURE.equals(resource) &&
          checkSelfPermission(Manifest.permission.RECORD_AUDIO) == PackageManager.PERMISSION_GRANTED) allowed.add(resource);
    }
    if (allowed.isEmpty()) request.deny();
    else request.grant(allowed.toArray(new String[0]));
  }

  @Override public void onRequestPermissionsResult(int requestCode, String[] permissions, int[] results) {
    super.onRequestPermissionsResult(requestCode, permissions, results);
    if (requestCode == MEDIA_PERMISSION_REQUEST && pendingPermissionRequest != null) {
      PermissionRequest request = pendingPermissionRequest;
      pendingPermissionRequest = null;
      grantRequestedResources(request);
    }
  }

  @Override protected void onActivityResult(int requestCode, int resultCode, Intent data) {
    super.onActivityResult(requestCode, resultCode, data);
    if (requestCode == FILE_CHOOSER_REQUEST && fileCallback != null) {
      Uri[] result = null;
      if (resultCode == RESULT_OK && data != null) {
        if (data.getClipData() != null) {
          int count = data.getClipData().getItemCount();
          result = new Uri[count];
          for (int i = 0; i < count; i++) result[i] = data.getClipData().getItemAt(i).getUri();
        } else if (data.getData() != null) result = new Uri[]{data.getData()};
      }
      fileCallback.onReceiveValue(result);
      fileCallback = null;
    }
  }

  @Override protected void onSaveInstanceState(Bundle state) {
    if (webView != null) webView.saveState(state);
    super.onSaveInstanceState(state);
  }

  @Override public void onBackPressed() {
    if (webView != null && webView.canGoBack()) webView.goBack();
    else super.onBackPressed();
  }

  @Override protected void onDestroy() {
    if (pendingPermissionRequest != null) pendingPermissionRequest.deny();
    if (fileCallback != null) fileCallback.onReceiveValue(null);
    if (webView != null) {
      webView.stopLoading();
      webView.setWebChromeClient(null);
      webView.setWebViewClient(null);
      webView.destroy();
      webView = null;
    }
    super.onDestroy();
  }
}
