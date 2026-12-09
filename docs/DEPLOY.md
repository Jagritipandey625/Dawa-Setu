# Deploy — Cloudflare Pages (issue #25)

Wrangler is a dev dependency. Always run it through `npm run cf -- …` (`scripts/cf.mjs`): that keeps wrangler's
login token, cache, logs and temp files inside the repo folder (`.wrangler/`, `tmp/`, both gitignored) — nothing on C:.

## Current deployment (2026-12-09)
- Production: **https://dawa-setu.pages.dev** (Pages project `dawa-setu`, production branch `main`, direct upload),
  deployed from `main` at `158d85c` (all PRs up to #77 merged). Redeploy after each merge to `main`, from `main`:
  `npm run pages:deploy`.
- KV `DS_KV` id `977f1ec6ebb949989dde065827806320` (bound in `wrangler.toml`): counter taps (`tap:`) and patient
  signals (`sig:`).
- Secrets set: `GEMINI_API_KEY` (photo reading, model `gemini-flash-lite-latest`, DECISIONS D10) and `COUNTER_PIN`
  (demo PIN; the value is in the local, gitignored `.dev.vars`).
- Outlet stock sheets (#36): the three demo sheets (`data/demo/sheets/*.csv`, imported into Google Sheets, shared
  "anyone with the link can view") are listed in the `STOCK_SHEETS` **secret** (kept out of this public repo), with
  `dataSource: "sample_sheet"` so the app shows them with the Demo tag. `/api/stock` also needs the
  `SHEETS_API_KEY` secret (a Google Cloud API key restricted to the Sheets API); without it the app uses demo stock
  plus counter taps. Secrets apply from the next deployment.
- Checked live from `main`: `/`, manifest, service worker, `/data/*` (incl. `nsq.json`), the sample-prescription
  photo flow (5 lines read -> plan), `/api/signal` GET 200, `/api/stock/tap` 401 with a wrong PIN, and the offline
  cold-start journey in headless Chrome at 360 px (type-ahead -> plan works with the network off; the photo button
  falls back to "Couldn't read the photo"). Still to do by hand: install on an Android phone (T13).
- Wrangler login: run wrangler only through `npm run cf -- ...`; the token lives in `.wrangler/config` (gitignored).
  The OAuth token expires; if wrangler says "Not logged in" or error 9109, run `! npm run cf -- login` again.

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

Also: `SHEETS_API_KEY`, `STOCK_SHEETS` (#36/#37), both secrets.

## After each deploy
- Open the app on the demo phones, close and reopen once so the new service worker takes over.
- Phone check (T13): install to home screen -> airplane mode -> cold start -> full type-ahead journey.
- `/api/*` is never precached (`navigateFallbackDenylist` in `vite.config.ts`); the data bundle and app shell are.
