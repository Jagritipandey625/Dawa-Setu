Cloudflare Pages Functions. The keys live only in the Cloudflare dashboard (secrets) or a local `.dev.vars` (gitignored; template in `.dev.vars.example`).

| Route | File | Issue |
|---|---|---|
| `POST /api/ocr` | `ocr.ts` — Gemini OCR proxy, `{ imageBase64, mode: 'rx' \| 'strip' }` | #23 |
| `GET /api/stock` | `stock.ts` — outlet stock sheets via Google Sheets API v4 (`SHEETS_API_KEY` secret, `STOCK_SHEETS` var: outletId → sheet id/range), 3.5 s per sheet in parallel, partial results, 30 s edge cache; 503 `stock_unavailable` without key/config, 502 when every sheet fails; logic in `_lib/sheets.ts` | #37 |
| `POST/GET /api/stock/tap` | `stock/tap.ts` — demo counter taps on KV `DS_KV` (`x-counter-pin` header = `COUNTER_PIN`); logic in `_lib/counterTap.ts` | #33 |

`ocr.ts` exports `handleOcr(request, env, fetch)` for tests (`ocr.test.ts`, run by `npm run test`). It shares result cleaning with the browser client through `src/core/ocrResult.ts`; the client is `src/data/ocr.ts` (4 s timeout).

Files and folders starting with `_` (`_lib/`, `_data/`) are not routes.
