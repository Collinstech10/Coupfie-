# Coupfie — Frontend Prototype

A polished, installable single-device couples-app demo. It uses React + Vite, Tailwind CSS, React Router, Zustand persistence, Framer Motion, Lucide icons and PWA support.

## Run locally

```bash
npm install
npm run dev
```

Open the local URL Vite prints (usually http://localhost:5173).

## Production build

```bash
npm run build
npm run preview
```

## Deploy

Import this folder into Vercel or Netlify. Build command: `npm run build`; output directory: `dist`.

## Calls and chat

Apply the SQL files in `supabase/migrations` to the connected Supabase project. Calls use browser WebRTC; allow microphone access, and camera access for video calls. For calls across restrictive networks, configure a TURN provider in Vercel:

- `VITE_TURN_URL` (one or more comma-separated TURN URLs)
- `VITE_TURN_USERNAME`
- `VITE_TURN_CREDENTIAL`

Redeploy after adding environment variables. Chat typing indicators use Realtime broadcasts; read receipts use the `message_receipts` table migration.

## Demo behaviour

- The partner switcher changes the active sender; both partners share the same local conversation.
- Chat replies are simulated locally.
- Calls and location are visual simulations only.
- Game answers are demo choices.
- Memories and settings persist in this browser's localStorage under `coupfie-state`.
- Reset demo data is available in Settings.

## Privacy and limitations

No backend, authentication, database, payments, API keys, real calls, GPS, push notifications or real partner synchronization are included. The app stores prototype content in local browser storage. The sample memory photo loads from Unsplash; replace it with a local asset if you want the prototype to work fully offline.

## PWA

The app uses `vite-plugin-pwa`. Run a production build and serve it over HTTPS (or localhost) to test installation. The supplied SVG icons are used for the demo manifest.
