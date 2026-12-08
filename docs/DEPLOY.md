# Deploy — Cloudflare Pages (issue #25)

Wrangler is a dev dependency. Always run it through `npm run cf -- …` (`scripts/cf.mjs`): that keeps wrangler's
login token, cache, logs and temp files inside the repo folder (`.wrangler/`, `tmp/`, both gitignored) — nothing on C:.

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

Later secrets / bindings, added with the features that need them: `SHEETS_API_KEY`, `STOCK_SHEETS` (#37),
`COUNTER_PIN` (#33), KV namespace `DS_KV` (#37, #41) in `wrangler.toml`.

## After each deploy
- Open the app on the demo phones, close and reopen once so the new service worker takes over.
- Phone check (T13): install to home screen -> airplane mode -> cold start -> full type-ahead journey.
- `/api/*` is never precached (`navigateFallbackDenylist` in `vite.config.ts`); the data bundle and app shell are.
