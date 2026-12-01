package com.suhas.nativeapp;

import android.Manifest;
import android.app.Activity;
import android.content.ActivityNotFoundException;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.net.ConnectivityManager;
import android.net.Network;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.graphics.Color;
import android.view.MotionEvent;
import android.view.WindowInsets;
import android.widget.FrameLayout;
import android.view.View;
import android.view.ViewGroup;
import android.webkit.CookieManager;
import android.webkit.PermissionRequest;
import android.webkit.ValueCallback;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceError;
import android.webkit.WebResourceRequest;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import java.util.ArrayList;
import java.util.List;

public class MainActivity extends Activity {
    private static final String HOME = "messenger".equals(BuildConfig.APP_KIND)
            ? "https://suhasgroup.pages.dev/messenger.html"
            : "https://suhasgroup.pages.dev/social.html#/home";
    private static final int REQ_MEDIA = 7001, REQ_FILE = 7002, REQ_NOTIF = 7003;
    private WebView web;
    private ValueCallback<Uri[]> fileCallback;
    private PermissionRequest pendingWebPermission;
    private String[] pendingResources = new String[0];
    private boolean showingOffline = false;
    private String lastUrl = HOME;
    private float touchDownX, touchDownY;
    private ConnectivityManager connectivity;
    private ConnectivityManager.NetworkCallback networkCallback;

    @Override public void onCreate(Bundle state) {
        super.onCreate(state);
        final boolean mess = "messenger".equals(BuildConfig.APP_KIND);
        final int brand = Color.parseColor(mess ? "#0084FF" : "#0A66C2");
        getWindow().setStatusBarColor(brand);
        getWindow().setNavigationBarColor(Color.WHITE);
        getWindow().getDecorView().setSystemUiVisibility(View.SYSTEM_UI_FLAG_LIGHT_NAVIGATION_BAR);
        try { UpdateNotifier.start(this, mess ? "suhasmessenger-latest" : "suhasnet-latest", BuildConfig.APP_NAME); } catch (Exception ignored) { }
        web = new WebView(this);
        web.setLayerType(View.LAYER_TYPE_HARDWARE, null);
        web.setBackgroundColor(Color.WHITE);
        FrameLayout shell = new FrameLayout(this);
        shell.setBackgroundColor(brand);
        shell.addView(web, new FrameLayout.LayoutParams(-1, -1));
        // Android 15 draws edge-to-edge: keep the page clear of the status bar, nav bar and keyboard.
        shell.setOnApplyWindowInsetsListener((v, insets) -> {
            int top, bottom;
            if (Build.VERSION.SDK_INT >= 30) {
                android.graphics.Insets i = insets.getInsets(WindowInsets.Type.systemBars() | WindowInsets.Type.ime());
                top = i.top; bottom = i.bottom;
            } else {
                top = insets.getSystemWindowInsetTop(); bottom = insets.getSystemWindowInsetBottom();
            }
            v.setPadding(0, top, 0, bottom);
            return insets;
        });
        setContentView(shell, new ViewGroup.LayoutParams(-1, -1));

        WebSettings s = web.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);
        s.setDatabaseEnabled(true);
        s.setMediaPlaybackRequiresUserGesture(false);
        s.setMixedContentMode(WebSettings.MIXED_CONTENT_NEVER_ALLOW);
        s.setCacheMode(WebSettings.LOAD_DEFAULT);
        s.setLoadsImagesAutomatically(true);
        s.setUserAgentString(s.getUserAgentString() + " " + (mess ? "SuhasMessengerAndroid/2.0" : "SuhasNetAndroid/2.0"));

        CookieManager cookies = CookieManager.getInstance();
        cookies.setAcceptCookie(true);
        cookies.setAcceptThirdPartyCookies(web, true);

        web.setWebViewClient(new WebViewClient() {
            @Override public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
                return !openInsideApp(request.getUrl());
            }
            @Override public void onPageFinished(WebView view, String url) {
                if (url != null && url.startsWith("https://") && !url.contains(".supabase.co")) {
                    lastUrl = url;
                    showingOffline = false;
                }
            }
            @Override public void onReceivedError(WebView view, WebResourceRequest request, WebResourceError error) {
                if (request.isForMainFrame()) showOffline();
            }
        });

        web.setWebChromeClient(new WebChromeClient() {
            @Override public void onPermissionRequest(PermissionRequest request) {
                runOnUiThread(() -> handleWebPermission(request));
            }
            @Override public boolean onShowFileChooser(WebView view, ValueCallback<Uri[]> callback, FileChooserParams params) {
                if (fileCallback != null) fileCallback.onReceiveValue(null);
                fileCallback = callback;
                try {
                    startActivityForResult(params.createIntent(), REQ_FILE);
                } catch (Exception e) {
                    fileCallback.onReceiveValue(null);
                    fileCallback = null;
                    return false;
                }
                return true;
            }
        });

        // Pull down at the top of the page to refresh the Suhas Net content.
        web.setOnTouchListener((view, event) -> {
            if (event.getAction() == MotionEvent.ACTION_DOWN) {
                touchDownX = event.getX();
                touchDownY = event.getY();
            } else if (event.getAction() == MotionEvent.ACTION_UP) {
                float dy = event.getY() - touchDownY;
                float dx = Math.abs(event.getX() - touchDownX);
                if (dy > 145 && dx < 90 && web.getScrollY() <= 0 && !showingOffline) {
                    web.clearCache(false);
                    web.reload();
                }
            }
            return false;
        });

        watchNetwork();
        if (Build.VERSION.SDK_INT >= 33 &&
                checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS) != PackageManager.PERMISSION_GRANTED) {
            requestPermissions(new String[]{Manifest.permission.POST_NOTIFICATIONS}, REQ_NOTIF);
        }
        Uri link = getIntent() == null ? null : getIntent().getData();
        web.loadUrl(link != null && isInternal(link) ? link.toString() : HOME);
    }

    @Override protected void onNewIntent(Intent intent) {
        super.onNewIntent(intent);
        setIntent(intent);
        Uri link = intent == null ? null : intent.getData();
        if (link != null && isInternal(link)) web.loadUrl(link.toString());
    }

    private boolean isInternal(Uri uri) {
        String scheme = uri.getScheme() == null ? "" : uri.getScheme();
        String host = uri.getHost() == null ? "" : uri.getHost();
        return scheme.equals("https") &&
                (host.equals("suhasgroup.pages.dev") || host.equals("suhasmax.pages.dev") || host.endsWith(".supabase.co"));
    }

    private boolean openInsideApp(Uri uri) {
        String scheme = uri.getScheme() == null ? "" : uri.getScheme();
        if (scheme.equals("file") || scheme.equals("about") || scheme.equals("blob") || scheme.equals("data")) return true;
        if (isInternal(uri)) return true;
        try { startActivity(new Intent(Intent.ACTION_VIEW, uri)); }
        catch (ActivityNotFoundException ignored) { }
        return false;
    }

    private void showOffline() {
        if (showingOffline) return;
        showingOffline = true;
        web.loadUrl("file:///android_asset/offline.html");
    }

    private void watchNetwork() {
        connectivity = (ConnectivityManager)getSystemService(CONNECTIVITY_SERVICE);
        networkCallback = new ConnectivityManager.NetworkCallback() {
            @Override public void onAvailable(Network network) {
                runOnUiThread(() -> {
                    if (showingOffline) {
                        showingOffline = false;
                        web.loadUrl(lastUrl);
                    }
                });
            }
        };
        try { connectivity.registerDefaultNetworkCallback(networkCallback); }
        catch (Exception e) { networkCallback = null; }
    }

    private void handleWebPermission(PermissionRequest request) {
        Uri origin = request.getOrigin();
        if (origin == null || !isInternal(origin)) {
            request.deny();
            return;
        }
        List<String> allowed = new ArrayList<>();
        List<String> need = new ArrayList<>();
        for (String resource : request.getResources()) {
            if (PermissionRequest.RESOURCE_VIDEO_CAPTURE.equals(resource)) {
                allowed.add(resource);
                if (checkSelfPermission(Manifest.permission.CAMERA) != PackageManager.PERMISSION_GRANTED)
                    need.add(Manifest.permission.CAMERA);
            } else if (PermissionRequest.RESOURCE_AUDIO_CAPTURE.equals(resource)) {
                allowed.add(resource);
                if (checkSelfPermission(Manifest.permission.RECORD_AUDIO) != PackageManager.PERMISSION_GRANTED)
                    need.add(Manifest.permission.RECORD_AUDIO);
            }
        }
        if (allowed.isEmpty()) {
            request.deny();
            return;
        }
        if (need.isEmpty()) {
            request.grant(allowed.toArray(new String[0]));
            return;
        }
        pendingWebPermission = request;
        pendingResources = allowed.toArray(new String[0]);
        requestPermissions(need.toArray(new String[0]), REQ_MEDIA);
    }

    @Override public void onRequestPermissionsResult(int code, String[] permissions, int[] results) {
        super.onRequestPermissionsResult(code, permissions, results);
        if (code == REQ_MEDIA && pendingWebPermission != null) {
            boolean allowed = results.length > 0;
            for (int result : results) if (result != PackageManager.PERMISSION_GRANTED) allowed = false;
            PermissionRequest request = pendingWebPermission;
            pendingWebPermission = null;
            if (allowed) request.grant(pendingResources);
            else request.deny();
            pendingResources = new String[0];
        }
    }

    @Override protected void onActivityResult(int code, int result, Intent data) {
        super.onActivityResult(code, result, data);
        if (code == REQ_FILE && fileCallback != null) {
            Uri[] selected = null;
            if (result == RESULT_OK && data != null) {
                if (data.getClipData() != null) {
                    int n = data.getClipData().getItemCount();
                    selected = new Uri[n];
                    for (int i = 0; i < n; i++) selected[i] = data.getClipData().getItemAt(i).getUri();
                } else if (data.getData() != null) selected = new Uri[]{data.getData()};
            }
            fileCallback.onReceiveValue(selected);
            fileCallback = null;
        }
    }

    @Override public void onBackPressed() {
        if (!showingOffline && web.canGoBack()) web.goBack();
        else super.onBackPressed();
    }

    @Override protected void onResume() { super.onResume(); if (web != null) web.onResume(); }
    @Override protected void onPause() { if (web != null) web.onPause(); super.onPause(); }

    @Override protected void onDestroy() {
        if (connectivity != null && networkCallback != null)
            try { connectivity.unregisterNetworkCallback(networkCallback); } catch (Exception ignored) { }
        if (pendingWebPermission != null) {
            try { pendingWebPermission.deny(); } catch (Exception ignored) { }
            pendingWebPermission = null;
        }
        if (fileCallback != null) {
            fileCallback.onReceiveValue(null);
            fileCallback = null;
        }
        if (web != null) {
            web.stopLoading();
            web.destroy();
        }
        super.onDestroy();
    }
}
