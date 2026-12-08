Cloudflare Pages Functions. The keys live only in the Cloudflare dashboard (secrets) or a local `.dev.vars` (gitignored; template in `.dev.vars.example`).

| Route | File | Issue |
|---|---|---|
| `POST /api/ocr` | `ocr.ts` — Gemini OCR proxy, `{ imageBase64, mode: 'rx' \| 'strip' }` | #23 |

`ocr.ts` exports `handleOcr(request, env, fetch)` for tests (`ocr.test.ts`, run by `npm run test`). It shares result cleaning with the browser client through `src/core/ocrResult.ts`; the client is `src/data/ocr.ts` (4 s timeout).
