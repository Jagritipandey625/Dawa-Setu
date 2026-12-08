# Deploy — Cloudflare Pages (issue #25)

Wrangler is a dev dependency. Always run it through `npm run cf -- …` (`scripts/cf.mjs`): that keeps wrangler's
login token, cache, logs and temp files inside the repo folder (`.wrangler/`, `tmp/`, both gitignored) — nothing on C:.

## Current deployment (2026-12-09)
- Production: **https://dawa-setu.pages.dev** (Pages project `dawa-setu`, production branch `main`, direct upload).
- Served build: the integration branch `feat/33-counter-screen` = `main` + every open PR (#53-#64) + demo counter mode
  + Jagriti's screens (#3, #4, #5, #15). Redeploy from `main` once those PRs are merged: `npm run pages:deploy`.
- KV `DS_KV` id `977f1ec6ebb949989dde065827806320` (bound in `wrangler.toml`).
- Secrets set: `COUNTER_PIN` (demo PIN; the value is in the local, gitignored `.dev.vars`). **Not set yet:**
  `GEMINI_API_KEY` -> `/api/ocr` answers 503 and the app uses type-ahead until the key owner runs
  `npm run cf -- pages secret put GEMINI_API_KEY --project-name dawa-setu`, then redeploys once so a new
  deployment picks the secret up.
- Checked live: `/`, manifest, service worker, `/data/*` (brotli: products 4.4 MB -> 0.64 MB), `/api/ocr` 503
  without key, `/api/stock/tap` 401 wrong PIN / 201 with PIN / GET reads it back.
- Wrangler login: run wrangler only through `npm run cf -- ...`; the token lives in `.wrangler/config` (gitignored).

## Local run (real Cloudflare runtime)
```bash
cp .dev.vars.example .dev.vars   # then put your own Gemini key in .dev.vars yourself (gitignored)
npm run pages:dev                # build + wrangler pages dev on http://127.0.0.1:8788
```
Without a key, `POST /api/ocr` answers `503 {"error":"ocr_unavailable"}` at once and the app falls back to type-ahead.

## First deploy (direct upload, one person's Cloudflare account)
1. Log in once (opens the browser): `npm run cf -- login`
2. Create the project once: `npm run cf -- pages project create dawa-setu --production-branch main`
3. Set the secret (wrangler prompts for the value; never type it on the command line, in chat or in a file that is
   committed): `npm run cf -- pages secret put GEMINI_API_KEY --project-name dawa-setu`
4. Deploy: `npm run pages:deploy` -> prints the `https://<hash>.dawa-setu.pages.dev` URL; production is
   `https://dawa-setu.pages.dev` when deployed from `main`.

Counter mode (#33) needs, once:
- KV: `npm run cf -- kv namespace create DS_KV` -> add the printed id to `wrangler.toml` as
  `[[kv_namespaces]]` `binding = "DS_KV"`, `id = "<id>"` (the id is not a secret).
- PIN: `npm run cf -- pages secret put COUNTER_PIN --project-name dawa-setu` (a demo PIN, typed at the prompt).
Locally, `npm run pages:dev` binds a local KV (`--kv DS_KV`) and reads `COUNTER_PIN` from `.dev.vars`.

Later: `SHEETS_API_KEY`, `STOCK_SHEETS` (#37).

## After each deploy
- Open the app on the demo phones, close and reopen once so the new service worker takes over.
- Phone check (T13): install to home screen -> airplane mode -> cold start -> full type-ahead journey.
- `/api/*` is never precached (`navigateFallbackDenylist` in `vite.config.ts`); the data bundle and app shell are.
