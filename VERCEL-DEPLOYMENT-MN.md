# DrTime v0.20.0 — Vercel frontend deployment

## Энэ багцын архитектур

- Vercel: React/Vite frontend (`npm run build:vercel`, output `dist`)
- Cloudflare Worker: existing API at `https://drtime.batzorig.workers.dev`
- Cloudflare D1, Queue, SMS and encrypted clinical data: remain on the existing Cloudflare environment.

`vercel.json` forwards every `/api/*` request to the existing Worker and serves the SPA for other routes. This keeps API calls same-origin from the browser and lets the Worker session cookie be set on the Vercel hostname.

## Vercel project settings

- Framework Preset: Vite (or Other)
- Install Command: `npm install`
- Build Command: `npm run build:vercel`
- Output Directory: `dist`
- Root Directory: repository root

Optional environment variable:
- `VITE_TURNSTILE_SITE_KEY`: public Turnstile site key only. Never put the Turnstile secret, SendSMS credentials, `CLINICAL_DATA_KEY`, or other Worker secrets in Vercel frontend environment variables.

## Important

This is a Vercel-hosted frontend with the current Cloudflare backend, not a migration of the Worker/D1 backend to Vercel. The existing Worker must remain deployed and configured. Before production use, add the Vercel hostname to the Cloudflare Turnstile widget's allowed hostnames and test login/session cookies, booking OTP, media upload/display, admin actions, and prescription flows.

No Cloudflare D1 migration is required for this UI-only Vercel frontend build. No production deployment has been performed by preparing this package.
