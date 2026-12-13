# Coupfie Android + Firebase Cloud Messaging

This repository is a React/Vite PWA. Capacitor configuration and the native push-notification client foundation are included, but a native Android project must be generated and built before FCM can run.

## App identity

- Android application ID: `com.collinstech.coupfie`
- Firebase project: `coupfie`
- Firebase sender ID: `11447570746`

## Local Android generation (requires Node.js, JDK 17+, Android Studio)

1. Install dependencies: `npm install`
2. Build web assets: `npm run build`
3. Generate Android platform: `npx cap add android`
4. Place the Firebase Android config at `android/app/google-services.json`. It must contain package `com.collinstech.coupfie`.
5. Run `npx cap sync android`.
6. Open Android Studio with `npx cap open android`.
7. Build and test on a physical Android device.

Do not commit service-account private-key JSON. The Android `google-services.json` is client configuration, not a server credential, but should still be checked for the correct project and package ID.

## Push client contract

- `initializeNativePushListeners()` installs native registration, receive, error, and tap listeners. It does not request permission.
- `requestNativePushPermission()` requests Android notification permission and registers with FCM.
- On successful registration, the app emits `coupfie:native-push-token` with `{ token, platform }`.
- The token must be sent to an authenticated Supabase Edge Function and stored against the signed-in user/device. Never write it to a public table without RLS.
- On logout, remove/revoke that device token from the backend.
- Handle token refresh by listening for subsequent registration events.

## Backend work still required

The current `send-push` Edge Function sends Web Push via VAPID. It must be extended (or paired with a separate function) to send FCM HTTP v1 messages using the server-side `FIREBASE_SERVICE_ACCOUNT` and `FIREBASE_PROJECT_ID` secrets. The function must mint a short-lived OAuth access token from the service-account credentials and call the FCM v1 projects.messages.send endpoint.

Do not expose either Firebase service-account JSON or private key through Vite environment variables, browser code, GitHub source, or app assets.

## Important

The native listener module is intentionally not wired to an automatic permission prompt or a backend token endpoint yet. This avoids prompting users before they opt in and avoids storing device tokens insecurely. Complete the authenticated token endpoint and settings UI before enabling native push in production. Existing PWA Web Push remains unchanged.
