# SUHAS GROUP Unified Platform Routing

## Goal

Keep one SUHAS GROUP web application and one canonical route per module. The installable PWA and the native Android wrapper are two clients of the same web origin; they must not become separately maintained copies of the feature set.

## Route source

- Machine-readable route registry: `routes.json`
- Existing module inventory and legacy-route compatibility: repository-root `MODULE_MANIFEST.json`
- Canonical production origin: `https://suhasgroup.pages.dev`
- Android package: `com.suhasgroup.app`
- GitHub source of truth: `suhasgroup/suhasgroup`

## Request flow

1. A user opens a module from the SUHAS GROUP Main Menu.
2. Both PWA and Android WebView navigate to the same canonical HTTPS route in `routes.json`.
3. Authentication and authorization remain enforced by the existing application and Supabase policies. A route entry is not an access grant.
4. The module calls the same existing same-origin assets/APIs and Supabase services. Do not copy module business logic into the Android wrapper.
5. The Android wrapper supplies native-only capabilities only when explicitly implemented and permission-granted. Unsupported capabilities must fail safely or use the web fallback.

## Update flow

- Shared HTML/CSS/JS/module updates: GitHub main -> verified Cloudflare Pages deployment -> both PWA and Android WebView load the same updated web code. PWA service-worker activation rules remain user-controlled.
- Android native-shell changes: signed Android release workflow -> `Software Updated` notification -> user taps `Install now` -> Android package installer requires user confirmation.
- A web deployment alone cannot update compiled Android-native code. Conversely, an APK update is not required for ordinary shared web-module changes.

## Parity rules

- Implement shared feature logic once in the web application wherever possible.
- Keep canonical route paths identical on both clients.
- Preserve legacy paths and query/hash parameters during migration.
- Keep per-module styling isolated; each module may retain its own visual identity.
- Keep auth, RLS, user data, and storage ownership unchanged.
- Do not add paid services or new backend dependencies without approval.
- Do not merge or deploy until the parity test matrix passes.

## Known platform differences to test

Camera/microphone, push notifications, file selection, downloads, external share/WPS handoff, background work, deep links, and OS installer flows can differ between Chrome/PWA and Android WebView. The current Android wrapper denies WebView media permission requests and only exposes a small FCM/top-of-page bridge; do not describe all native capabilities as equivalent until each is implemented and tested.

## Required release checklist

- [ ] Validate every route in the registry against the current menu and module manifest.
- [ ] Test login, logout, session persistence, and protected routes on PWA and Android.
- [ ] Test module navigation, browser back, deep links, query strings, and hashes.
- [ ] Test file picker, download, and share behavior on real Android hardware.
- [ ] Test service-worker update prompt and Android native updater independently.
- [ ] Confirm Supabase RLS prevents cross-user access.
- [ ] Run mobile layout/performance checks and regression tests for adjacent modules.
- [ ] Verify Cloudflare production deployment before announcing live availability.
