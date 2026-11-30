package com.suhas.net.app;

import android.Manifest;
import android.app.Activity;
import android.app.AlertDialog;
import android.app.NotificationManager;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.net.Uri;
import android.media.RingtoneManager;
import android.os.Build;
import android.os.Bundle;
import android.provider.Settings;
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

import androidx.core.graphics.Insets;
import androidx.core.view.ViewCompat;
import androidx.core.view.WindowInsetsCompat;
import androidx.swiperefreshlayout.widget.SwipeRefreshLayout;

import java.util.ArrayList;
import java.util.List;

public class MainActivity extends Activity {
    private static final int APP_PERMISSIONS_REQUEST = 4101;
    private static final String HOME_URL = "https://suhasgroup.pages.dev/social.html";
    private static final String TRUSTED_HOST = "suhasgroup.pages.dev";

    private WebView webView;
    private SwipeRefreshLayout refreshLayout;
    private volatile boolean pageAtTop = true;
    private PermissionRequest pendingWebPermission;
    private boolean pageLoaded;
    private static final int FILE_CHOOSER_REQUEST = 4102;
    private static final int RINGTONE_PICKER_REQUEST = 4103;
    private String pendingRingtoneCallerId;
    private ValueCallback<Uri[]> filePathCallback;

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        if (getIntent() != null && getIntent().getBooleanExtra("suhas_is_call", false)) {
            getWindow().addFlags(android.view.WindowManager.LayoutParams.FLAG_SHOW_WHEN_LOCKED
                    | android.view.WindowManager.LayoutParams.FLAG_TURN_SCREEN_ON);
        }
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
        if (!com.google.firebase.FirebaseApp.getApps(this).isEmpty()) {
            com.google.firebase.messaging.FirebaseMessaging.getInstance().getToken()
                    .addOnSuccessListener(token -> {
                        getSharedPreferences("suhas_push", MODE_PRIVATE)
                                .edit().putString("fcm_token", token).apply();
                        if (webView != null) webView.post(() ->
                                webView.evaluateJavascript(
                                        "window.dispatchEvent(new Event('suhas-fcm-token-ready'))", null));
                    });
        }
        UpdateCheckWorker.schedule(this);
        requestAppPermissions();
        maybePromptFullScreenIntentAccess();
    }

    private void configureWebView() {
        WebSettings settings = webView.getSettings();
        settings.setJavaScriptEnabled(true);
        settings.setDomStorageEnabled(true);
        settings.setUserAgentString(settings.getUserAgentString() + " SuhasNetApp/1.0");
        settings.setDatabaseEnabled(true);
        settings.setMediaPlaybackRequiresUserGesture(false);
        settings.setAllowFileAccess(false);
        settings.setAllowContentAccess(true);
        settings.setMixedContentMode(WebSettings.MIXED_CONTENT_NEVER_ALLOW);

        webView.addJavascriptInterface(new Object() {
            @JavascriptInterface
            public void atTop(boolean top) { pageAtTop = top; }

            @JavascriptInterface
            public String getFcmToken() {
                return getSharedPreferences("suhas_push", MODE_PRIVATE).getString("fcm_token", "");
            }

            @JavascriptInterface
            public String getAppId() {
                return BuildConfig.APPLICATION_ID;
            }

            @JavascriptInterface
            public boolean openSuhasMess(String recipientId, String conversationId, String mode) {
                final String recipient = recipientId == null ? "" : recipientId.trim();
                final String conversation = conversationId == null ? "" : conversationId.trim();
                final String action = mode == null ? "" : mode.trim().toLowerCase(java.util.Locale.ROOT);
                boolean messageOnly = "message".equals(action);
                if (!validUuid(conversation) || (!messageOnly && !validUuid(recipient)) ||
                        !(messageOnly || "audio".equals(action) || "video".equals(action))) return false;
                try {
                    getPackageManager().getPackageInfo("com.suhasmess.app", 0);
                } catch (PackageManager.NameNotFoundException notInstalled) {
                    if (messageOnly) return false;
                    runOnUiThread(() -> showSuhasMessInstallPrompt());
                    return true;
                }
                runOnUiThread(() -> {
                    Intent handoff = new Intent("com.suhasmess.app.OPEN_FROM_SUHASNET");
                    handoff.setClassName("com.suhasmess.app", "com.suhas.messenger.app.SuhasNetHandoffActivity");
                    handoff.putExtra("recipient_id", recipient);
                    handoff.putExtra("conversation_id", conversation);
                    handoff.putExtra("call_mode", action);
                    try {
                        startActivity(handoff);
                    } catch (SecurityException denied) {
                        Toast.makeText(MainActivity.this, "Install the official SuhasMess build signed for the SUHAS app family.", Toast.LENGTH_LONG).show();
                    } catch (Exception error) {
                        Toast.makeText(MainActivity.this, "Could not open SuhasMess. Please update the app.", Toast.LENGTH_LONG).show();
                    }
                });
                return true;
            }
            @JavascriptInterface
            public void showCallerRingtonePicker(String callerId) {
                if (callerId == null || callerId.trim().isEmpty()) return;
                runOnUiThread(() -> {
                    int[] selected = {RingtoneCatalog.getForCaller(MainActivity.this, callerId)};
                    new AlertDialog.Builder(MainActivity.this)
                            .setTitle("Choose ringtone for this caller")
                            .setSingleChoiceItems(RingtoneCatalog.NAMES, selected[0], (dialog, which) -> selected[0] = which)
                            .setPositiveButton("Save", (dialog, which) -> {
                                RingtoneCatalog.saveForCaller(MainActivity.this, callerId, selected[0]);
                                Toast.makeText(MainActivity.this, "Caller ringtone saved", Toast.LENGTH_SHORT).show();
                            })
                            .setNeutralButton("Use device ringtone", (dialog, which) -> {
                                pendingRingtoneCallerId = callerId;
                                Intent picker = new Intent(RingtoneManager.ACTION_RINGTONE_PICKER);
                                picker.putExtra(RingtoneManager.EXTRA_RINGTONE_TYPE, RingtoneManager.TYPE_RINGTONE);
                                picker.putExtra(RingtoneManager.EXTRA_RINGTONE_TITLE, "Select device ringtone");
                                picker.putExtra(RingtoneManager.EXTRA_RINGTONE_SHOW_DEFAULT, true);
                                picker.putExtra(RingtoneManager.EXTRA_RINGTONE_SHOW_SILENT, false);
                                String current = RingtoneCatalog.getDeviceRingtoneUriForCaller(MainActivity.this, callerId);
                                if (current != null) picker.putExtra(RingtoneManager.EXTRA_RINGTONE_EXISTING_URI, Uri.parse(current));
                                startActivityForResult(picker, RINGTONE_PICKER_REQUEST);
                            })
                            .setNegativeButton("Cancel", null)
                            .show();
                });
            }

            @JavascriptInterface
            public boolean isRingtoneEnabled() {
                return RingtoneCatalog.isRingtoneEnabled(MainActivity.this);
            }

            @JavascriptInterface
            public void setRingtoneEnabled(boolean enabled) {
                RingtoneCatalog.setRingtoneEnabled(MainActivity.this, enabled);
            }

            @JavascriptInterface
            public boolean areBubblesEnabled() {
                return RingtoneCatalog.areBubblesEnabled(MainActivity.this);
            }

            @JavascriptInterface
            public void setBubblesEnabled(boolean enabled) {
                RingtoneCatalog.setBubblesEnabled(MainActivity.this, enabled);
            }

            @JavascriptInterface
            public void stopCallRingtone() {
                SuhasFirebaseMessagingService.stopCallRingtone();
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
                runOnUiThread(() -> handleWebPermission(request));
            }

            @Override
            public boolean onShowFileChooser(WebView view, ValueCallback<Uri[]> callback, FileChooserParams params) {
                if (filePathCallback != null) filePathCallback.onReceiveValue(null);
                filePathCallback = callback;
                try {
                    startActivityForResult(params.createIntent(), FILE_CHOOSER_REQUEST);
                } catch (Exception e) {
                    filePathCallback = null;
                    return false;
                }
                return true;
            }

            @Override
            public void onPermissionRequestCanceled(PermissionRequest request) {
                if (pendingWebPermission == request) pendingWebPermission = null;
            }
        });
    }

    private void requestAppPermissions() {
        List<String> wanted = new ArrayList<>();
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
            if (checkSelfPermission(Manifest.permission.CAMERA) != PackageManager.PERMISSION_GRANTED)
                wanted.add(Manifest.permission.CAMERA);
            if (checkSelfPermission(Manifest.permission.RECORD_AUDIO) != PackageManager.PERMISSION_GRANTED)
                wanted.add(Manifest.permission.RECORD_AUDIO);
        }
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
        if (intent != null && intent.getBooleanExtra("suhas_is_call", false)) {
            getWindow().addFlags(android.view.WindowManager.LayoutParams.FLAG_SHOW_WHEN_LOCKED
                    | android.view.WindowManager.LayoutParams.FLAG_TURN_SCREEN_ON);
        } else {
            getWindow().clearFlags(android.view.WindowManager.LayoutParams.FLAG_SHOW_WHEN_LOCKED
                    | android.view.WindowManager.LayoutParams.FLAG_TURN_SCREEN_ON);
        }
        String target = intent == null ? null : intent.getStringExtra("suhas_target_url");
        if (webView != null && target != null && isTrustedAppUrl(target)) {
            webView.loadUrl(target);
        }
    }

    private static boolean validUuid(String value) {
        return value != null && value.matches("(?i)^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$");
    }

    private void showSuhasMessInstallPrompt() {
        boolean skipped = getSharedPreferences("suhas_net", MODE_PRIVATE).getBoolean("skip_suhasmess_prompt", false);
        if (skipped) {
            Toast.makeText(this, "SuhasMess is required for audio/video calling.", Toast.LENGTH_LONG).show();
            return;
        }
        new AlertDialog.Builder(this)
                .setTitle("SuhasMess required")
                .setMessage("SuhasMess is required for the full calling experience. Install SuhasMess to continue.\n\nThe official SuhasMess APK will be listed on the SUHAS GROUP release page when published. Download only the dedicated SuhasMess release.")
                .setPositiveButton("Install SuhasMess", (dialog, which) -> {
                    Intent page = new Intent(Intent.ACTION_VIEW, Uri.parse("https://github.com/suhasgroupin-web/suhasgroup/releases"));
                    try { startActivity(page); } catch (Exception ignored) { Toast.makeText(this, "Could not open the official release page.", Toast.LENGTH_LONG).show(); }
                })
                .setNegativeButton("Continue Without Installing", (dialog, which) -> {
                    getSharedPreferences("suhas_net", MODE_PRIVATE).edit().putBoolean("skip_suhasmess_prompt", true).apply();
                    Toast.makeText(this, "Audio/video calling requires SuhasMess. You can continue using SuhasNet.", Toast.LENGTH_LONG).show();
                })
                .show();
    }

    private void handleWebPermission(PermissionRequest request) {
        Uri origin = request.getOrigin();
        if (origin == null || !"https".equalsIgnoreCase(origin.getScheme()) ||
                !TRUSTED_HOST.equalsIgnoreCase(origin.getHost())) {
            request.deny();
            return;
        }

        boolean needsCamera = false;
        boolean needsMic = false;
        for (String resource : request.getResources()) {
            if (PermissionRequest.RESOURCE_VIDEO_CAPTURE.equals(resource)) needsCamera = true;
            else if (PermissionRequest.RESOURCE_AUDIO_CAPTURE.equals(resource)) needsMic = true;
        }

        if (!needsCamera && !needsMic) {
            request.deny();
            return;
        }

        boolean cameraOk = !needsCamera || checkSelfPermission(Manifest.permission.CAMERA) == PackageManager.PERMISSION_GRANTED;
        boolean micOk = !needsMic || checkSelfPermission(Manifest.permission.RECORD_AUDIO) == PackageManager.PERMISSION_GRANTED;
        if (cameraOk && micOk) {
            request.grant(captureResources(request));
            return;
        }

        if (pendingWebPermission != null) pendingWebPermission.deny();
        pendingWebPermission = request;
        List<String> missing = new ArrayList<>();
        if (needsCamera && !cameraOk) missing.add(Manifest.permission.CAMERA);
        if (needsMic && !micOk) missing.add(Manifest.permission.RECORD_AUDIO);
        requestPermissions(missing.toArray(new String[0]), APP_PERMISSIONS_REQUEST);
    }

    @Override
    public void onRequestPermissionsResult(int requestCode, String[] permissions, int[] grantResults) {
        super.onRequestPermissionsResult(requestCode, permissions, grantResults);
        if (requestCode != APP_PERMISSIONS_REQUEST) return;

        if (pendingWebPermission != null) {
            PermissionRequest request = pendingWebPermission;
            pendingWebPermission = null;
            Uri origin = request.getOrigin();
            boolean trusted = origin != null && "https".equalsIgnoreCase(origin.getScheme()) &&
                    TRUSTED_HOST.equalsIgnoreCase(origin.getHost());
            boolean allowed = trusted;
            for (String resource : request.getResources()) {
                if (PermissionRequest.RESOURCE_VIDEO_CAPTURE.equals(resource))
                    allowed &= checkSelfPermission(Manifest.permission.CAMERA) == PackageManager.PERMISSION_GRANTED;
                else if (PermissionRequest.RESOURCE_AUDIO_CAPTURE.equals(resource))
                    allowed &= checkSelfPermission(Manifest.permission.RECORD_AUDIO) == PackageManager.PERMISSION_GRANTED;
            }
            if (allowed) request.grant(captureResources(request)); else request.deny();
        }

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

    private String[] captureResources(PermissionRequest request) {
        List<String> out = new ArrayList<>();
        for (String r : request.getResources())
            if (PermissionRequest.RESOURCE_VIDEO_CAPTURE.equals(r) || PermissionRequest.RESOURCE_AUDIO_CAPTURE.equals(r)) out.add(r);
        return out.toArray(new String[0]);
    }

    @Override
    protected void onActivityResult(int requestCode, int resultCode, Intent data) {
        super.onActivityResult(requestCode, resultCode, data);
        if (requestCode == RINGTONE_PICKER_REQUEST) {
            if (resultCode == RESULT_OK && pendingRingtoneCallerId != null) {
                Uri picked = data == null ? null : data.getParcelableExtra(RingtoneManager.EXTRA_RINGTONE_PICKED_URI);
                if (picked == null) picked = RingtoneManager.getDefaultUri(RingtoneManager.TYPE_RINGTONE);
                RingtoneCatalog.saveDeviceRingtoneForCaller(this, pendingRingtoneCallerId, picked == null ? null : picked.toString());
                Toast.makeText(this, "Device ringtone saved for this caller", Toast.LENGTH_SHORT).show();
            }
            pendingRingtoneCallerId = null;
            return;
        }
        if (requestCode != FILE_CHOOSER_REQUEST || filePathCallback == null) return;
        filePathCallback.onReceiveValue(WebChromeClient.FileChooserParams.parseResult(resultCode, data));
        filePathCallback = null;
    }

    private void maybePromptFullScreenIntentAccess() {
        if (Build.VERSION.SDK_INT < 34) return;
        NotificationManager manager = getSystemService(NotificationManager.class);
        if (manager == null || manager.canUseFullScreenIntent()) return;
        android.content.SharedPreferences prefs = getSharedPreferences("suhas_call_settings", MODE_PRIVATE);
        if (prefs.getBoolean("full_screen_prompted", false)) return;
        prefs.edit().putBoolean("full_screen_prompted", true).apply();
        new AlertDialog.Builder(this)
                .setTitle("Allow lock-screen call alerts")
                .setMessage("Allow full-screen notifications so incoming SUHAS calls can appear while your phone is locked. Android requires your approval.")
                .setPositiveButton("Open Settings", (dialog, which) -> {
                    try {
                        startActivity(new Intent(Settings.ACTION_MANAGE_APP_USE_FULL_SCREEN_INTENT,
                                Uri.parse("package:" + getPackageName())));
                    } catch (Exception ignored) { }
                })
                .setNegativeButton("Not now", null)
                .show();
    }

    @Override
    protected void onResume() {
        super.onResume();
        if (webView != null) webView.post(() ->
                webView.evaluateJavascript("window.dispatchEvent(new Event('suhas-fcm-token-ready'))", null));
    }

    @Override
    public void onBackPressed() {
        if (webView != null && webView.canGoBack()) webView.goBack();
        else super.onBackPressed();
    }

    @Override
    protected void onDestroy() {
        if (pendingWebPermission != null) pendingWebPermission.deny();
        if (webView != null) {
            webView.stopLoading();
            webView.destroy();
        }
        super.onDestroy();
    }
}
