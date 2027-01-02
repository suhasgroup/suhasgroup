package com.suhasgroup.app;

import android.Manifest;
import android.app.Activity;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.view.View;
import android.webkit.JavascriptInterface;
import android.webkit.PermissionRequest;
import android.webkit.ValueCallback;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceRequest;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.FrameLayout;
import android.widget.Toast;
import android.util.Base64;
import java.io.OutputStream;
import java.io.File;
import java.io.FileOutputStream;
import androidx.core.content.FileProvider;

import androidx.core.graphics.Insets;
import androidx.core.view.ViewCompat;
import androidx.core.view.WindowInsetsCompat;
import androidx.swiperefreshlayout.widget.SwipeRefreshLayout;

import java.util.ArrayList;
import java.util.List;

public class MainActivity extends Activity {
    private static final int APP_PERMISSIONS_REQUEST = 4101;
    private static final int WEB_MEDIA_PERMISSION_REQUEST = 4103;
    private static final String HOME_URL = "https://suhasgroup.pages.dev/";
    private static final String TRUSTED_HOST = "suhasgroup.pages.dev";

    private WebView webView;
    private SwipeRefreshLayout refreshLayout;
    private volatile boolean pageAtTop = true;
    private boolean pageLoaded;
    private static final int FILE_CHOOSER_REQUEST = 4102;
    private static final int CREATE_EXCEL_REQUEST = 4104;
    private byte[] pendingDownloadBytes;
    private String pendingDownloadMime = "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";
    private ValueCallback<Uri[]> filePathCallback;
    private PermissionRequest pendingWebPermissionRequest;
    private String[] pendingWebPermissionResources = new String[0];

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        getWindow().setStatusBarColor(0xFF071A33);
        getWindow().setNavigationBarColor(0xFF071A33);

        webView = new WebView(this);
        refreshLayout = new SwipeRefreshLayout(this);
        // Instant refresh: no spinner or loading indicator is shown.
        refreshLayout.setColorSchemeColors(0x00000000);
        refreshLayout.setProgressBackgroundColorSchemeColor(0x00000000);
        refreshLayout.addView(webView, new FrameLayout.LayoutParams(-1, -1));
        refreshLayout.setOnChildScrollUpCallback((parent, child) -> !pageAtTop || webView.getScrollY() > 0);
        refreshLayout.setOnRefreshListener(() -> {
            refreshLayout.setRefreshing(false);
            webView.reload();
        });

        // Keep the page below the status bar / cutout and above the navigation bar and keyboard.
        FrameLayout root = new FrameLayout(this);
        root.setBackgroundColor(0xFF071A33);
        root.addView(refreshLayout, new FrameLayout.LayoutParams(-1, -1));
        ViewCompat.setOnApplyWindowInsetsListener(root, (v, insets) -> {
            Insets bars = insets.getInsets(WindowInsetsCompat.Type.systemBars() | WindowInsetsCompat.Type.displayCutout());
            Insets ime = insets.getInsets(WindowInsetsCompat.Type.ime());
            v.setPadding(bars.left, bars.top, bars.right, Math.max(bars.bottom, ime.bottom));
            return WindowInsetsCompat.CONSUMED;
        });
        setContentView(root);
        ViewCompat.requestApplyInsets(root);
        configureWebView();
        com.google.firebase.messaging.FirebaseMessaging.getInstance().getToken()
                .addOnSuccessListener(token -> getSharedPreferences("suhas_push", MODE_PRIVATE)
                        .edit().putString("fcm_token", token).apply());
        UpdateCheckWorker.schedule(this);
        requestAppPermissions();
    }

    private android.speech.tts.TextToSpeech speech;
    private boolean speechReady;

    @Override
    protected void onPause() {
        if (speech != null) speech.stop();
        super.onPause();
    }

    private void configureWebView() {
        WebSettings settings = webView.getSettings();
        settings.setJavaScriptEnabled(true);
        settings.setDomStorageEnabled(true);
        settings.setUserAgentString(settings.getUserAgentString() + " SuhasGroupApp/1.0");
        settings.setDatabaseEnabled(true);
        settings.setMediaPlaybackRequiresUserGesture(false);
        settings.setAllowFileAccess(false);
        settings.setAllowContentAccess(true);
        settings.setMixedContentMode(WebSettings.MIXED_CONTENT_NEVER_ALLOW);

        speech = new android.speech.tts.TextToSpeech(getApplicationContext(), status -> {
            if (status == android.speech.tts.TextToSpeech.SUCCESS && speech != null) {
                speech.setLanguage(new java.util.Locale("bn", "BD"));
                speechReady = true;
            }
        });

        webView.addJavascriptInterface(new Object() {
            @JavascriptInterface
            public void speak(String text, float pitch) {
                if (text == null || text.length() > 300) return;
                runOnUiThread(() -> {
                    if (!speechReady || speech == null) return;
                    speech.setPitch(Math.max(0.5f, Math.min(1.6f, pitch)));
                    speech.speak(text, android.speech.tts.TextToSpeech.QUEUE_FLUSH, null, "suhas-world");
                });
            }

            @JavascriptInterface
            public void stopSpeaking() {
                runOnUiThread(() -> { if (speech != null) speech.stop(); });
            }

            @JavascriptInterface
            public void atTop(boolean top) { pageAtTop = top; }

            @JavascriptInterface
            public String getFcmToken() {
                return getSharedPreferences("suhas_push", MODE_PRIVATE).getString("fcm_token", "");
            }

            @JavascriptInterface
            public void saveFile(String base64, String fileName, String mimeType) {
                if (base64 == null || base64.length() > 40_000_000) return;
                runOnUiThread(() -> {
                    try {
                        pendingDownloadBytes = Base64.decode(base64, Base64.DEFAULT);
                        pendingDownloadMime = (mimeType == null || mimeType.trim().isEmpty())
                                ? "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" : mimeType;
                        Intent create = new Intent(Intent.ACTION_CREATE_DOCUMENT);
                        create.addCategory(Intent.CATEGORY_OPENABLE);
                        create.setType(pendingDownloadMime);
                        create.putExtra(Intent.EXTRA_TITLE,
                                (fileName == null || fileName.trim().isEmpty()) ? "O5_Bill_Exchange.xlsx" : fileName);
                        startActivityForResult(create, CREATE_EXCEL_REQUEST);
                    } catch (Exception e) {
                        pendingDownloadBytes = null;
                        Toast.makeText(MainActivity.this, "Could not prepare Excel download.", Toast.LENGTH_LONG).show();
                    }
                });
            }

            @JavascriptInterface
            public void shareFile(String base64, String fileName, String mimeType) {
                if (base64 == null || base64.length() > 40_000_000) return;
                runOnUiThread(() -> {
                    try {
                        byte[] bytes = Base64.decode(base64, Base64.DEFAULT);
                        File shareDir = new File(getCacheDir(), "shared");
                        if (!shareDir.exists() && !shareDir.mkdirs()) throw new java.io.IOException("Cannot create share folder");
                        String safeName = (fileName == null || fileName.trim().isEmpty())
                                ? "O5_Bill_Exchange.xlsx" : fileName.replaceAll("[^A-Za-z0-9._-]", "_");
                        File outFile = new File(shareDir, safeName);
                        try (FileOutputStream output = new FileOutputStream(outFile)) { output.write(bytes); }
                        Uri contentUri = FileProvider.getUriForFile(MainActivity.this,
                                getPackageName() + ".fileprovider", outFile);
                        String type = (mimeType == null || mimeType.trim().isEmpty())
                                ? "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" : mimeType;
                        Intent send = new Intent(Intent.ACTION_SEND);
                        send.setType(type);
                        send.putExtra(Intent.EXTRA_STREAM, contentUri);
                        send.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
                        send.setClipData(android.content.ClipData.newUri(getContentResolver(), safeName, contentUri));
                        startActivity(Intent.createChooser(send, "Open Excel with"));
                    } catch (Exception e) {
                        Toast.makeText(MainActivity.this, "Could not open the app chooser. Please use Download Excel.", Toast.LENGTH_LONG).show();
                    }
                });
            }
        }, "SuhasApp");

        webView.setWebViewClient(new WebViewClient() {
            @Override
            public void onPageFinished(WebView view, String url) {
                refreshLayout.setRefreshing(false);
                // Pull-to-refresh only when the touched area is scrolled to the top (never during calls, modals or inputs).
                view.evaluateJavascript("(function(){if(window.__sgPtr)return;window.__sgPtr=1;document.addEventListener('touchstart',function(e){var n=e.target,top=true;try{if(n.closest&&n.closest('#sm-call,#sm-modal,.sm-modal,input,textarea,video,[contenteditable]'))top=false;while(top&&n&&n!==document.body&&n!==document.documentElement){if(n.scrollHeight>n.clientHeight+2){var o=getComputedStyle(n).overflowY;if((o==='auto'||o==='scroll')&&n.scrollTop>0){top=false;break}}n=n.parentNode}if((document.scrollingElement||document.documentElement).scrollTop>0)top=false}catch(_){}try{SuhasApp.atTop(top)}catch(_){}},{passive:true,capture:true})})();", null);
            }

            @Override
            public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
                Uri uri = request.getUrl();
                // Keep the SUHAS Group origin inside the app. Open external sites in the system browser.
                if ("https".equalsIgnoreCase(uri.getScheme()) && TRUSTED_HOST.equalsIgnoreCase(uri.getHost())) {
                    return false;
                }
                try {
                    startActivity(new android.content.Intent(android.content.Intent.ACTION_VIEW, uri));
                } catch (Exception ignored) { }
                return true;
            }
        });

        webView.setWebChromeClient(new WebChromeClient() {
            @Override
            public void onPermissionRequest(PermissionRequest request) {
                runOnUiThread(() -> handleWebPermissionRequest(request));
            }

            @Override
            public boolean onShowFileChooser(WebView view, ValueCallback<Uri[]> callback, FileChooserParams params) {
                if (filePathCallback != null) filePathCallback.onReceiveValue(null);
                filePathCallback = callback;
                try {
                    Intent chooserIntent;
                    try {
                        chooserIntent = params.createIntent();
                    } catch (Exception ignored) {
                        chooserIntent = new Intent(Intent.ACTION_OPEN_DOCUMENT);
                        chooserIntent.addCategory(Intent.CATEGORY_OPENABLE);
                        chooserIntent.setType("*/*");
                    }
                    chooserIntent.addCategory(Intent.CATEGORY_OPENABLE);
                    String[] acceptTypes = params.getAcceptTypes();
                    if (acceptTypes != null && acceptTypes.length > 0) {
                        List<String> validTypes = new ArrayList<>();
                        for (String type : acceptTypes) {
                            if (type != null && type.trim().contains("/")) validTypes.add(type.trim());
                        }
                        if (validTypes.size() == 1) chooserIntent.setType(validTypes.get(0));
                        else if (!validTypes.isEmpty()) {
                            chooserIntent.setType("*/*");
                            chooserIntent.putExtra(Intent.EXTRA_MIME_TYPES, validTypes.toArray(new String[0]));
                        }
                    }
                    chooserIntent.putExtra(Intent.EXTRA_ALLOW_MULTIPLE,
                            params.getMode() == WebChromeClient.FileChooserParams.MODE_OPEN_MULTIPLE);
                    startActivityForResult(chooserIntent, FILE_CHOOSER_REQUEST);
                } catch (Exception e) {
                    filePathCallback = null;
                    Toast.makeText(MainActivity.this, "Unable to open file picker. Please check your Android file access.", Toast.LENGTH_LONG).show();
                    return false;
                }
                return true;
            }

        });
    }

    private void handleWebPermissionRequest(PermissionRequest request) {
        if (request == null) return;
        Uri origin = request.getOrigin();
        if (origin == null || !"https".equalsIgnoreCase(origin.getScheme())
                || !TRUSTED_HOST.equalsIgnoreCase(origin.getHost())) {
            request.deny();
            return;
        }

        List<String> androidPermissions = new ArrayList<>();
        List<String> webResources = new ArrayList<>();
        for (String resource : request.getResources()) {
            if (PermissionRequest.RESOURCE_AUDIO_CAPTURE.equals(resource)) {
                webResources.add(resource);
                if (checkSelfPermission(Manifest.permission.RECORD_AUDIO) != PackageManager.PERMISSION_GRANTED)
                    androidPermissions.add(Manifest.permission.RECORD_AUDIO);
            } else if (PermissionRequest.RESOURCE_VIDEO_CAPTURE.equals(resource)) {
                webResources.add(resource);
                if (checkSelfPermission(Manifest.permission.CAMERA) != PackageManager.PERMISSION_GRANTED)
                    androidPermissions.add(Manifest.permission.CAMERA);
            } else {
                // Deny unsupported WebView capabilities rather than granting broad access.
                request.deny();
                return;
            }
        }

        if (webResources.isEmpty()) {
            request.deny();
            return;
        }
        if (pendingWebPermissionRequest != null) {
            pendingWebPermissionRequest.deny();
            pendingWebPermissionRequest = null;
            pendingWebPermissionResources = new String[0];
        }

        if (androidPermissions.isEmpty()) {
            request.grant(webResources.toArray(new String[0]));
            return;
        }

        pendingWebPermissionRequest = request;
        pendingWebPermissionResources = webResources.toArray(new String[0]);
        requestPermissions(androidPermissions.toArray(new String[0]), WEB_MEDIA_PERMISSION_REQUEST);
    }

    private void requestAppPermissions() {
        List<String> wanted = new ArrayList<>();
        if (Build.VERSION.SDK_INT >= 33) {
            String[] extra = {Manifest.permission.POST_NOTIFICATIONS, Manifest.permission.READ_MEDIA_IMAGES,
                    Manifest.permission.READ_MEDIA_VIDEO, Manifest.permission.READ_MEDIA_AUDIO};
            for (String perm : extra)
                if (checkSelfPermission(perm) != PackageManager.PERMISSION_GRANTED) wanted.add(perm);
        } else if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M && Build.VERSION.SDK_INT <= 32 &&
                checkSelfPermission(Manifest.permission.READ_EXTERNAL_STORAGE) != PackageManager.PERMISSION_GRANTED) {
            wanted.add(Manifest.permission.READ_EXTERNAL_STORAGE);
        }
        if (wanted.isEmpty()) {
            loadHome();
        } else {
            requestPermissions(wanted.toArray(new String[0]), APP_PERMISSIONS_REQUEST);
        }
    }

    private boolean isTrustedAppUrl(String value) {
        try {
            Uri uri = Uri.parse(value);
            return "https".equalsIgnoreCase(uri.getScheme())
                    && TRUSTED_HOST.equalsIgnoreCase(uri.getHost());
        } catch (Exception ignored) {
            return false;
        }
    }

    private void loadHome() {
        if (!pageLoaded && webView != null) {
            pageLoaded = true;
            String target = getIntent() == null ? null : getIntent().getStringExtra("suhas_target_url");
            webView.loadUrl(target != null && isTrustedAppUrl(target) ? target : HOME_URL);
        }
    }

    @Override
    protected void onNewIntent(Intent intent) {
        super.onNewIntent(intent);
        setIntent(intent);
        String target = intent == null ? null : intent.getStringExtra("suhas_target_url");
        if (webView != null && target != null && isTrustedAppUrl(target)) {
            webView.loadUrl(target);
        }
    }

    @Override
    public void onRequestPermissionsResult(int requestCode, String[] permissions, int[] grantResults) {
        super.onRequestPermissionsResult(requestCode, permissions, grantResults);
        if (requestCode == WEB_MEDIA_PERMISSION_REQUEST) {
            PermissionRequest pending = pendingWebPermissionRequest;
            String[] resources = pendingWebPermissionResources;
            pendingWebPermissionRequest = null;
            pendingWebPermissionResources = new String[0];
            if (pending == null) return;

            List<String> grantedResources = new ArrayList<>();
            for (String resource : resources) {
                String permission = PermissionRequest.RESOURCE_AUDIO_CAPTURE.equals(resource)
                        ? Manifest.permission.RECORD_AUDIO
                        : PermissionRequest.RESOURCE_VIDEO_CAPTURE.equals(resource)
                                ? Manifest.permission.CAMERA : null;
                if (permission != null && checkSelfPermission(permission) == PackageManager.PERMISSION_GRANTED)
                    grantedResources.add(resource);
            }
            if (grantedResources.isEmpty()) pending.deny();
            else pending.grant(grantedResources.toArray(new String[0]));
            return;
        }
        if (requestCode != APP_PERMISSIONS_REQUEST) return;

        loadHome();
        if (grantResults.length > 0) {
            for (int result : grantResults) {
                if (result != PackageManager.PERMISSION_GRANTED) {
                    Toast.makeText(this, "Some permissions were denied. Enable them in Android Settings to use calls or notifications.", Toast.LENGTH_LONG).show();
                    break;
                }
            }
        }
    }

    @Override
    protected void onActivityResult(int requestCode, int resultCode, Intent data) {
        super.onActivityResult(requestCode, resultCode, data);
        if (requestCode == CREATE_EXCEL_REQUEST) {
            if (resultCode == RESULT_OK && data != null && data.getData() != null && pendingDownloadBytes != null) {
                try (OutputStream output = getContentResolver().openOutputStream(data.getData())) {
                    if (output == null) throw new java.io.IOException("Unable to open destination");
                    output.write(pendingDownloadBytes);
                    Toast.makeText(this, "Excel file saved successfully.", Toast.LENGTH_SHORT).show();
                } catch (Exception e) {
                    Toast.makeText(this, "Excel save failed. Please try again.", Toast.LENGTH_LONG).show();
                }
            }
            pendingDownloadBytes = null;
            return;
        }
        if (requestCode != FILE_CHOOSER_REQUEST || filePathCallback == null) return;
        filePathCallback.onReceiveValue(WebChromeClient.FileChooserParams.parseResult(resultCode, data));
        filePathCallback = null;
    }

    @Override
    public void onBackPressed() {
        if (webView != null && webView.canGoBack()) webView.goBack();
        else super.onBackPressed();
    }

    @Override
    protected void onDestroy() {
        if (speech != null) { speech.shutdown(); speech = null; }
        if (pendingWebPermissionRequest != null) {
            pendingWebPermissionRequest.deny();
            pendingWebPermissionRequest = null;
        }
        if (webView != null) {
            webView.stopLoading();
            webView.destroy();
        }
        super.onDestroy();
    }
}
