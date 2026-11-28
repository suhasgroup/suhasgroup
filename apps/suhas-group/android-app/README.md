# SUHAS GROUP Android wrapper

- Package ID: `com.suhasgroup.app`
- Loads the existing production Group site: `https://suhasgroup.pages.dev/`
- This is an additive Android project. It does not change the Cloudflare website or its data.
- Camera and microphone are declared as Android runtime permissions and bridged to WebView only for the trusted HTTPS Group origin.
- Android 13+ notification permission is requested at first launch. This permission alone does not create a push-notification delivery service; existing web push configuration must still be validated separately.
- External HTTPS destinations open in the system browser. The SUHAS Group origin stays in the app.

## Free build

The GitHub Actions workflow `.github/workflows/android-apk.yml` builds a debug APK on the dedicated `android/suhas-group-webview` branch. Run it from Actions or push a change to the Android project. Download the `suhas-group-android-debug` artifact from the successful workflow run.

This first build is an unsigned debug APK for testing, not a Play Store release. A production-signed release requires a signing key; do not store that key in the repository.
