# SUHAS Messenger — Standalone Native Android app

Optional standalone native Android shell for SUHAS Messenger. Messenger remains available inside SUHAS NET too. This app opens the existing experience at `https://suhasgroup.pages.dev/messenger.html`. The current web UI, navigation, authentication and Supabase data are unchanged.

## Call and message behaviour
- Audio and video calls use the existing SUHAS Messenger WebRTC and Supabase Realtime call signalling.
- Incoming call notifications use Firebase Cloud Messaging.
- This app and SUHAS NET share the same account, conversations and `suhas_call_invites` backend. No duplicate call/chat tables are introduced.

## Firebase — existing project only
This app is configured for the existing Firebase project `suhasgroupbd`; it does not create a new Firebase project. Register Android package `com.suhas.messenger.app` inside that existing project, then put the matching downloaded `google-services.json` in `app/google-services.json`. Until then, the app can build without FCM initialization, but background incoming-call push notifications will not be available.

## Build
Open this folder as an Android Gradle project. Release signing is supplied only through environment variables; do not commit signing keys or secrets.
