# Coupfie

A private couples space built with React, Vite, Zustand, Supabase Auth, PostgreSQL, Storage and Realtime. Features include account pairing with invite codes, shared chat and media, read receipts, daily couple prompts, games, memories, private notes, location sharing, browser voice/video calls and web push notifications.

## Run locally

```bash
npm install
npm run dev
npm run build
npm run preview
``

## Environment

Configure these Vite variables in your local `.env` file and in Vercel:

- `VITE_SUPABASE_URL` (or `NEXT_PUBLIC_SUPABASE_URL`)
- `VITE_SUPABASE_PUBLISHABLE_KEY` (or `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`)

Use only the Supabase publishable/anon key in browser code. Never expose a service-role key.

For reliable calls across restrictive networks, configure a TURN provider in Vercel:

- `VITE_TURN_URL` (comma-separated TURN URLs)
- `VITE_TURN_USERNAME`
- `VITE_TURN_CREDENTIAL`

The TURN credential is delivered to the browser at runtime; use a provider that issues short-lived credentials where possible. Redeploy after changing environment variables.

## Supabase

Apply the SQL migrations in `supabase/migrations` to the same Supabase project configured in Vercel. The app uses Supabase Auth, row-level security, Realtime, and private Storage buckets. Do not disable RLS on user data.

The `send-push` Edge Function and its VAPID/webhook secrets must be configured in Supabase for server-sent push notifications. Users must grant notification permission in their browser. The PWA push worker is served from `/push-sw.js`.

## Deployment

Vercel build command: `npm run build`; output directory: `dist`. Deploy over HTTPS for camera, microphone, geolocation, service workers and push notifications.

## Important behaviour

- Couple creation and invite-code joining pair two authenticated accounts.
- Chat, memories, daily prompt answers and game answers are shared through Supabase.
- Browser calls use WebRTC and Supabase signaling; TURN is recommended for mobile networks and restrictive NATs.
- Location sharing is opt-in and each location expires after two hours.
- Notification delivery requires a working Edge Function, configured VAPID keys, and at least one active device subscription.
