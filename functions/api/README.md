Cloudflare Pages Functions. The keys live only in the Cloudflare dashboard (secrets) or a local `.dev.vars` (gitignored; template in `.dev.vars.example`).

| Route | File | Issue |
|---|---|---|
| `POST /api/ocr` | `ocr.ts` — Gemini OCR proxy, `{ imageBase64, mode: 'rx' \| 'strip' }` | #23 |
| `GET /api/stock` | `stock.ts` — outlet stock sheets via Google Sheets API v4 (`SHEETS_API_KEY` secret, `STOCK_SHEETS` var: outletId → sheet id/range), 3.5 s per sheet in parallel, partial results, 30 s edge cache; 503 `stock_unavailable` without key/config, 502 when every sheet fails; logic in `_lib/sheets.ts` | #37 |
| `POST/GET /api/stock/tap` | `stock/tap.ts` — demo counter taps on KV `DS_KV` (`x-counter-pin` header = `COUNTER_PIN`); logic in `_lib/counterTap.ts` | #33 |
| `POST/GET /api/signal` | `signal.ts` — anonymous patient signals on KV `DS_KV` (keys `sig:*`, TTL 15 days); logic in `_lib/signal.ts`, client `src/data/signalsSync.ts` | #41 |

### `/api/signal`

- `POST` body: one signal or an array of up to 20, each **exactly** `{ facilityId, key, status: 'got' | 'not_given', ts, source: 'patient_tap' }`. Any extra or missing field → `400` (T30). `ts` is clamped to the server clock; older than 14 days → `400`. Body over 8,000 chars → `413`. More than 60 signals per minute from one IP → `429` (in-memory only; the IP is never stored). Success → `201 { ok: true, stored: n }`. A resent signal is stored once (the KV key is built from the five fields).
- `GET ?days=7` (1–14) `[&facilityId=…]` → `{ days, counts: [{ facilityId, key, notGiven, got, last }] }`, most "Not given" first — the `remote` argument of `aggregate()` in `src/core/signals.ts`.
- `GET ?view=signals&hours=72` (1–168) `[&facilityId=…]` → `{ hours, signals: PatientSignal[] }`, newest first — patient taps for the confidence engine.
- No KV binding → `503`. One KV listing is reused for 5 s inside an isolate (KV list calls are metered; the radar polls).

`ocr.ts` exports `handleOcr(request, env, fetch)` for tests (`ocr.test.ts`, run by `npm run test`). It shares result cleaning with the browser client through `src/core/ocrResult.ts`; the client is `src/data/ocr.ts` (4 s timeout).

Files and folders starting with `_` (`_lib/`, `_data/`) are not routes.
