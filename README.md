# Pingbot

Pingbot is a multi-user website/API uptime monitor built for Cloudflare’s free tier. The browser manages monitors through a React dashboard; a Cloudflare Worker stores data in D1 and a one-minute Cron Trigger performs checks even when the dashboard is closed.

## Stack and architecture

```text
Browser (Cloudflare Pages / React)
          │ HTTPS + session cookie
          ▼
Cloudflare Worker REST API ───── Cron Trigger (every minute)
          │                              │
          └──────────── Cloudflare D1 ◄──┘
```

The Worker is the only component allowed to make monitored outbound requests. Sessions are opaque, HTTP-only cookies; passwords are salted PBKDF2-SHA-256 hashes using Web Crypto.

## Features and limits

- Registration, login, logout, expiry, ownership checks, and D1-backed auth rate limiting. Passwords require at least 8 characters with upper, lower, and numeric characters.
- GET/HEAD monitors with expected status, 1/5/15/60-minute intervals, pause/resume, history, and 30-day uptime.
- SSRF protection for non-web schemes, local/private/link-local addresses, and common metadata hostnames.
- Maximum 10 endpoints per user; manual monitoring is limited to 3 runs per hour.
- Set `OWNER_EMAIL` in Worker configuration to designate your owner account. The owner bypasses application endpoint/manual-ping caps and can use custom 1–1440 minute intervals; Cloudflare free-tier quotas still apply.
- No Docker, email provider, paid service, or frontend secret.

## Local setup

Requirements: Node.js 20+, npm, and a Cloudflare account for D1/Workers. Install dependencies and start the frontend:

```bash
npm install
npx wrangler d1 create pingbot
# Copy the returned database_id into wrangler.toml
npx wrangler d1 migrations apply pingbot --local
npx wrangler dev
npm run dev --workspace=frontend
```

Set `VITE_API_BASE_URL=http://localhost:8787` in `frontend/.env.local` if the frontend cannot use its default relative API URL. For local Worker development, use `FRONTEND_ORIGIN=http://localhost:5173` in `.dev.vars`.

## Production deployment

1. Create the D1 database and replace `REPLACE_WITH_DATABASE_ID` in `wrangler.toml`.
2. Apply migrations: `npx wrangler d1 migrations apply pingbot --remote`.
3. Set the deployed Pages origin in Wrangler: `npx wrangler secret put FRONTEND_ORIGIN` (or use the vars block for non-secret configuration). Keep the origin exact, including scheme and hostname.
4. Deploy the API: `npx wrangler deploy`.
5. Create a Pages project named `pingbot`, set `VITE_API_BASE_URL` to the Worker URL, build with `npm run build --workspace=frontend`, and publish `frontend/dist`.
6. For GitHub Actions, add `CLOUDFLARE_API_TOKEN` and `CLOUDFLARE_ACCOUNT_ID` repository secrets. The workflow validates pull requests and deploys Worker and Pages on `main`.

The Cron Trigger is declared in `wrangler.toml` as `* * * * *`. It selects only enabled endpoints whose interval has elapsed and isolates failures per endpoint.

## API

The Worker exposes the requested REST endpoints under `/api`: auth routes, endpoint CRUD and pause/resume, dashboard summary, result history, and a rate-limited authenticated `POST /api/monitor/run`.

## Security notes

All user ownership is derived from the session cookie. D1 statements are parameterized. Cookies are HTTP-only, Secure, and SameSite=Lax. CORS is limited to `FRONTEND_ORIGIN`; production must use HTTPS. The Worker does not act as an arbitrary proxy and never exposes password hashes.

## Verification

```bash
npm run typecheck
npm test
npm run build
```

Future improvements include email-based recovery, notification channels, configurable retention, and multi-region check locations.
