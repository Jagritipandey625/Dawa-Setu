# Decisions log

One entry per decision: date, decision, why. Newest last. Change a decision by adding a new entry that replaces it.

| # | Date | Decision | Why |
|---|---|---|---|
| D1 | 2026-12-08 | Stack: **React 19 + TypeScript (strict) + Vite 8 + Tailwind 4**, PWA via `vite-plugin-pwa`, font via `@fontsource/noto-sans-devanagari` (bundled, no CDN) | Current official Vite template; nothing in the plan needs React 18. The npm font package is self-hosted and precached, same result as `public/fonts` with less manual work. Tailwind 4 keeps the theme in `src/index.css` (`@theme`), no config file. |
| D2 | 2026-12-08 | **Dummy data is allowed** (mentors confirmed). We build the complete system and run it on realistic dummy data where real data does not exist, clearly labelled in the app | Stock, patient taps and outlet sheets do not exist publicly. Showing the full working system matters more than shrinking features. Rules: PLAN §5.0. |
| D3 | 2026-12-08 | **Trust layer adopted** (Jagriti's plan, merged into PLAN v2): outlet inventory sheets → `/api/stock`, confidence engine, counter mode via KV, live radar, strip check against CDSCO NSQ lists | It backs the deck's stock-confidence, radar and strip-check promises with working code. |
| D4 | 2026-12-08 | Outlet sheets are read with the **Google Sheets API v4 (read-only API key, server-side)**, not "publish to web" CSV; sheet rows carry our **`medicine_id`** | Published CSVs refresh only every few minutes (breaks the live demo) and are blocked by CORS in the browser. Predefined ids avoid a second name matcher on the server. |
| D5 | 2026-12-08 | Confidence shown as **words + freshness badge**; the 1–5 evidence strength appears only in "How do we know?" | Simple for the patient; dots read like a probability. |
| D6 | 2026-12-08 | Dummy **quality** data (NSQ "flagged" batches) uses **fictional manufacturers only** | Never imply a real company's batch failed a test. |
| D7 | 2026-12-08 | `types.ts`: `askFor` is an object (`AskFor`), the JA saving field is `saving`, and the trust-layer types are part of the first contract (#2) | Resolves the PLAN §6.3 / §7.2 mismatch; adding the types now avoids a second contract PR. |
| D10 | 2026-12-09 | Photo reading (OCR): model **`gemini-flash-lite-latest`**, server budget **7.5 s with one retry** on 429/500/503, client timeout **8 s** (was 3.5 s / 4 s) | Measured live on 10 calls of a synthetic slip: typical 0.9–3.8 s with outliers of 8.4 s and >9 s plus a Google 503, so about 1 photo in 3 missed 4 s. `gemini-flash-latest` exceeded 9 s on every call. The spinner says "Reading the prescription…" and every failure still goes to type-ahead. |

## Open (to record when answered)
- Organisers: is pre-written code allowed? Final deliverables (video length, slides, repo link)? Judging rounds?
