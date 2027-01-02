# FIDARAR AI

**FIDARAR AI** is an AI assistant by **WHYTRL** (Why Technology And Research Labs).
Chat, learn, and create in English and Bangla (বাংলা).

## What works

- **Homepage + guest chat** — works with no configuration at all. Without an
  AI key it runs in a clearly labelled **demo mode**; set `OPENAI_API_KEY`,
  `GOOGLE_GEMINI_API_KEY` or `HF_TOKEN` (Hugging Face) and the same chat answers live.
- **Accounts** — email/password signup and login (bcrypt-hashed passwords,
  signed session cookies). Needs `DATABASE_URL` + `JWT_SECRET`.
- **Saved conversations, templates, community, challenges, notifications** —
  need the database.
- **Plans & payment** — Free / Pro (৳299/month) / Premium (৳999/month).
  Paid plans activate only after a verified payment via SSLCommerz or Stripe;
  until those keys are set, the app says so honestly instead of faking success.

## Tech stack

React 19 + TypeScript + Tailwind CSS (client), Express + tRPC + Socket.io
(server), MySQL/TiDB via Drizzle ORM.

## Run locally

```bash
pnpm install
pnpm dev        # http://localhost:3000
pnpm check      # typecheck
pnpm test       # tests
pnpm build      # migrations (if DATABASE_URL set) + client + server bundle
pnpm start      # production server
```

Copy `.env.example` to `.env` and fill in what you have. Everything is
optional at boot — features turn on as their keys are provided. Never commit
real keys.

## Deploy on Vercel

The repo is Vercel-ready: `vercel.json` routes `/api/*` to the serverless
function in `api/index.ts` and everything else to the SPA. The build runs
database migrations first when `DATABASE_URL` is set (TiDB Cloud works —
TLS is enabled automatically for `tidbcloud.com` hosts, or set
`DATABASE_SSL=true`).

Set these in Vercel → Project → Settings → Environment Variables as needed:

| Variable | Needed for |
| --- | --- |
| `DATABASE_URL` | Accounts, saved chats, subscriptions |
| `DATABASE_SSL` | `true` for TiDB Cloud / TLS databases |
| `JWT_SECRET` | Login sessions (long random string, 16+ chars) |
| `OPENAI_API_KEY`, `GOOGLE_GEMINI_API_KEY` or `HF_TOKEN` | Live AI chat (else demo mode) |
| `FIDARAR_AI_MODEL` | Optional model override |
| `SSLCOMMERZ_STORE_ID`, `SSLCOMMERZ_STORE_PASSWORD` | Bangladesh payments |
| `SSLCOMMERZ_SANDBOX` | `true` while testing payments |
| `STRIPE_SECRET_KEY` | Card payments |
| `APP_URL` | Public site URL for payment callbacks |

## Honest status

Some advanced screens (media generation, video editor, analytics dashboards)
depend on provider keys that may not be configured; where a feature is not
configured, the app labels it instead of showing fake data or fake success.
