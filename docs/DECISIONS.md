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
| D8 | 2026-12-09 | Confidence engine: "not enough evidence" threshold is **summed weight < 0.1** (PLAN §6.9 first said 0.5); evidence lines are `kind\|param` strings (`sheet`, `counter`, `patients_got`, `patients_not_given`) parsed with `parseEvidenceLine` | With 0.5 a single patient tap (weight ≤ 0.5) could never count, contradicting T27, and a lone 30 h old sheet row would read "Stock not known" instead of PLAN §4.4's "Possibly available · 30 h ago". With 0.1 any named-source row inside 72 h counts and a lone patient tap counts for about a day. `StockOutlook.lines` stays `string[]` so `types.ts` does not change. |
| D9 | 2026-12-09 | Confidence engine counts only the **newest** outlet-sheet row and the **newest** counter tap per (outlet, medicine); every patient tap counts | A sheet row or counter tap is the outlet's current state, so a counter correcting itself ("in" 2 h ago, "out" now) must read "Reported out", not "Mixed". Patient taps are separate events. Found while wiring demo counter mode (#33). |

## Open (to record when answered)
- Organisers: is pre-written code allowed? Final deliverables (video length, slides, repo link)? Judging rounds?
