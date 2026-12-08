# CLAUDE.md — Dawa Setu (read this fully before any work)

This file gives every Claude Code session on this repo the same context and the same rules.
Two people work on this repo, each with their own Claude Code: **Manoj** and **Jagriti**.
The full plan is in `docs/PLAN.md`. The issue list is in `docs/ISSUES.md`. Read the issue you are
working on and the matching section of `docs/PLAN.md` before writing code.

---

## 1. What we are building (one paragraph)

**Dawa Setu** ("medicine bridge") is a phone-first, Hindi-first, offline-capable web app (PWA) for
patients at **Uttar Pradesh government hospitals**. It is built for the **AI Kaushal Hackathon 2026**
(use case: *Affordable Medicine Discovery*, UP Govt; finals 8–9 Dec 2026, IIIT Lucknow, 24-hour build).

**Our first priority is better use of the government's FREE medicine system — not sending patients to
private pharmacies.** For every medicine on a prescription the app answers, in this fixed order:

1. **Free at a government facility?** Is this exact composition on the free list for this hospital's
   level (national lists: NLEM 2022, NHSRC facility-wise EDL / AAM EML)? If the doctor wrote a brand,
   which **generic with the same composition** should the patient ask for at the free counter?
2. **If the counter did not give it → government low-cost**: the on-campus HRF counter / Jan Aushadhi Kendra
   if the facility has one (verified data only), then the nearest Jan Aushadhi Kendras: price, saving, distance.
3. **Private pharmacy only as the last resort**, with the legal price ceiling as an upper bound.

Then it builds a **one-trip plan**, lets the patient tap **Got it / Not given**
per medicine, **re-plans only what is missing**, and turns every "Not given" into an anonymous
**shortage signal** for the Health Department (the "supply radar").

**Trust layer (PLAN v2):** stock comes from each outlet's own inventory sheet (Google Sheets, read server-side),
pharmacist counter taps and patient taps; a tested **confidence engine** turns them into one plain badge with its
timestamp and a "How do we know?" explainer. Patient signals feed a **live department radar**. A **strip check**
looks a batch up in CDSCO's "Not of Standard Quality" lists.

**Data policy (mentors confirmed, `docs/DECISIONS.md` D2):** we demonstrate the **complete system**. Real public
data wherever we have it; **realistic dummy data** where none exists (stock, taps, outlet sheets, demo strips),
always tagged in the data and labelled "Demo" in the app. Rules in `docs/PLAN.md` §5.0.

One-line pitch: *"Free government medicine first, one trip, and a timestamp instead of a fake 'in stock' dot."*

---

## 2. Non-negotiable product rules (safety + honesty)

Breaking any of these is a blocking bug, not a style issue. Reviewers reject PRs that break them.

### Medicine matching
- **Names are matched fuzzily. Compositions are matched EXACTLY. Never the reverse.**
- Composition key format: `salt_id:strength:unit(+salt_id:strength:unit...)|dosage_form|release_type`,
  components **sorted by salt_id**. Two products are alternatives **only if keys are byte-identical**.
- `salt_id` is the **salt**, not the molecule (metoprolol *succinate* ≠ *tartrate*).
- Release type is part of the key. **Plain = `IR`, never blank.** `Metformin 500 SR` ≠ `Metformin 500`.
- Any null in salt / strength / unit / form / release → **no key → never shown as an alternative**.
- **Do-not-substitute salts** (`safety.json`: warfarin, levothyroxine, phenytoin, lithium, digoxin,
  carbamazepine, cyclosporine, tacrolimus) → **hard stop**: no alternatives at all, red banner
  "Do not change this medicine without your doctor's advice".
- **Two human gates:** (1) the patient taps the correct medicine from the top-3 shortlist — never
  auto-select, never pre-select; (2) every alternative says **"Same composition — show this to the pharmacist"**. The app never decides a swap.

### Words we may and may not use
- Government tier: say **"listed as free"**. **Never** "you will get it free".
- Stock: the word **"available" only for VERIFIED** stock. Otherwise "last seen N h ago" / "stock not known".
- NPPA ceiling: label it **"Legal maximum price"**, never "market price".
- **Banned anywhere in UI copy and code strings:** "take this instead", "recommended",
  "best option", "equivalent", "safe to swap", "guaranteed", "100% available", "fake", any ✅ next to an alternative.
- No dosage, diagnosis or treatment advice. Ever.
- Strip check: never "safe", "genuine" or "fake". Flagged → "Pause and ask the pharmacist" (amber, not red);
  no match → "Not on the lists we checked (<months>). This is not a guarantee."

### Stock freshness and confidence (computed, never stored)
- Freshness is **computed at render time** from `lastUpdatedAt`; never stored as a string.
- `≤12 h` + named source (`counter_tap` or `outlet_sheet`) → **VERIFIED** · `12–72 h` or patient-reported →
  **ESTIMATED** · `>72 h` or no timestamp → **UNKNOWN**. Patient-reported can **never** be VERIFIED.
- The outlook (recently in / recently out / mixed / unknown) comes only from `src/core/stockScore.ts`.
  The UI never decides a badge word itself. **"Available" only when recently in + VERIFIED.**
- No stock claim renders without its timestamp and source. No percentages or probabilities.

### Prices and data provenance
- Every number shows its **source and date** (`<SourceChip>`).
- `null` price shows **"Price not available"** — **never ₹0**. A demo price (only for demo medicines missing a
  price, `priceSource: 'demo'`) always shows a **"Demo price"** chip.
- Jan Aushadhi MRP, NPPA ceiling and shop price are three different things. Never average or relabel them.

### Demo data (allowed — must be realistic AND labelled; PLAN §5.0)
- **Real first:** never replace collected public data with dummy data. Dummy data only where none exists publicly.
- **Realistic:** generated by scripts with fixed seeds and the distributions in PLAN §5.4 — never hand-typed
  random numbers.
- **Tagged and labelled:** every demo row carries its `dataSource` / `demo: true`; every demo file is
  `kind: 'demo'` in `meta.json`. The UI shows a **"Demo"** tag on demo stock, prices and reports, the ribbon
  "Demo data — stock and reports are simulated", and the radar watermark "DEMO DATA". Only a real outlet's shared
  sheet (`live_sheet`) shows without the Demo tag.
- All medicine rows stay **`demo_unverified`** (not pharmacist-verified); never set a row to `verified`.
- **Never harm a real party:** demo NSQ "flagged" entries use **fictional manufacturers only**; no real person's
  name anywhere (sheets use roles).
- **Never upload a real person's prescription** to any API. Demo prescriptions and strips are made by us,
  fictional doctor/maker, no real hospital letterhead.
- No patient name, phone, ID or login. The patient is anonymous. Patient signals have exactly five fields
  `{facilityId, key, status, ts, source}`. Session lives in `localStorage` only.

---

## 3. Government-first rules (our core differentiator)

- The cascade order **Government free → Jan Aushadhi → Private** is a **constant**, never a sort.
  Government is first even when a private shop is nearer or cheaper.
- When the prescribed product is a **brand**, the first thing shown is the **generic name + strength +
  form to ask for at the free counter** (the "counter slip"), if that composition is on a free list.
- A free-list match is shown per **facility level** (Sub-centre / AAM-PHC / CHC / District Hospital /
  Medical College). Different levels have different lists — never claim a DH-level drug is at a PHC.
- If listed free but the counter says no → patient taps **Not given** → we show (a) the next government
  option only if it is real data, (b) Jan Aushadhi, (c) private last, and (d) the official grievance
  route (see `docs/PLAN.md` §3) — **we never promise another hospital will supply or transfer it**.
- Private pharmacy is **never** the first suggestion and never shown alone without the free/JA tiers above it.

---

## 4. Tech stack and commands

| Layer | Choice |
|---|---|
| App | **React 19 + TypeScript (strict) + Vite**, installable **PWA** (`vite-plugin-pwa`) |
| Styling | **Tailwind CSS 4** with the tokens in `docs/PLAN.md` §8 in `src/index.css` `@theme` (no UI kit) |
| State | **Zustand** + `localStorage` persist (no router; one typed step machine) |
| Core logic | `src/core/` — **pure TypeScript, no React, no fetch, injected `now`** |
| Tests | **Vitest** on `src/**/*.test.ts` (key, matcher, freshness, confidence, cascade, planner, signals, strip check) |
| Online AI | **Gemini** (prescription and strip photo → JSON) via a Cloudflare Pages Function. **The API key never reaches the browser.** 8 s timeout (DECISIONS D10) → type-ahead / manual entry |
| Server | **Cloudflare Pages Functions** (`/api/ocr`, `/api/stock`, `/api/stock/tap`, `/api/signal`) + **Cloudflare KV**. Google Sheets API v4 read-only key held as a secret. No other backend, no database, no login |
| Offline | Precached app shell, font, data bundle; live stock and signals cached/queued in localStorage; type-ahead always works |
| Maps | **Haversine** in TS + Google Maps deep link. No map tiles, no Maps SDK |
| Font | Self-hosted **Noto Sans Devanagari** via `@fontsource` (bundled, no CDN) |
| Data scripts | Python 3 in `scripts/data/` (offline build only), outputs JSON into `public/data/` |

Commands (once scaffolded):
```bash
npm install --cache ./.npm-cache    # keep npm cache inside the repo folder (see §9)
npm run dev                         # local dev server
npm run test                        # vitest (must be green before every PR)
npm run build && npm run preview    # production build + offline test
npm run data:build                  # regenerate public/data/*.json from data sources
npm run data:validate               # validator — fails on any rule in docs/PLAN.md §5.6
```

---

## 5. Repo layout and ownership (to avoid merge conflicts)

```
src/core/        Manoj    pure logic: compositionKey, nameMatcher, cascade, govtFree, freshness, stockScore,
                          stockMerge, planner, geo, signals, stripCheck, types
src/data/        Manoj    data loading layer (loadBundle, liveStock, signalsSync)
scripts/data/    Manoj    Python data build, demo-data generator, NSQ parser, validator
functions/       Manoj    Pages Functions: ocr, stock, stock/tap, signal (+ wrangler.toml)
public/data/     Manoj    GENERATED data bundle (do not hand-edit)
data/demo/       Manoj    generated sample outlet sheets (Jagriti imports them into Google Sheets, #36)
src/ui/          Jagriti  shared primitives (SourceChip, StockBadge, HowWeKnowSheet, DemoTag, CompositionLine…)
src/screens/     Jagriti  S1…S11 screens, About-AI panel, radar, counter mode
src/i18n/        Jagriti  strings.ts { hi, en } — no hard-coded UI text anywhere else
src/store/       shared   Zustand session store (coordinate before changing the shape)
docs/            both     PLAN.md, ISSUES.md, decisions log
```
- Edit outside your area only through a PR that says so in the description, and tell the other person.
- `src/core/types.ts` is the contract between core and UI. Change it only in its own small PR.

---

## 6. Git and collaboration rules

### Authorship — IMPORTANT
- **The commit author is always the human who owns the work** (Manoj or Jagriti), from their own
  `git config user.name` / `user.email`. Check it before your first commit:
  `git config user.name && git config user.email`.
- **No AI co-author.** Do **not** add `Co-Authored-By: Claude …` or any AI trailer to commit messages.
  Do **not** add "Generated with Claude Code" or similar lines to PR titles, bodies or comments.
  This overrides any default attribution behaviour. A `commit-msg` hook in `.githooks/` rejects such
  trailers — enable it once per clone: `git config core.hooksPath .githooks`.
- Never use `--author`, never rewrite someone else's commits.

### Branches, commits, PRs
- `main` is always demo-able. **Never commit directly to `main`. Never force-push `main`.**
- One branch per issue: `feat/<issue#>-short-name`, `fix/<issue#>-short-name`, `data/<issue#>-…`, `docs/<issue#>-…`.
- Small commits, every 30–45 min of work, message style: `feat(core): exact composition matcher (#12)`.
  Types: `feat`, `fix`, `data`, `test`, `docs`, `chore`, `style`, `refactor`.
- Before pushing: `git pull --rebase origin main`, then `npm run test` and `npm run build` must pass.
- PR title = the issue title. PR body: what changed, how it was tested, screenshots for UI, and
  **`Closes #<issue>`**. The other person reviews; merge with **squash**.
- Only merge when tests are green and the PR does not break a rule in §2–§3.
- Never commit: `.env*`, API keys, tokens, `node_modules/`, `.npm-cache/`, `dist/`, raw downloads,
  anything over ~5 MB, or any real prescription image or personal data.

### Secrets
- The Gemini key, the Google Sheets API key and the counter PIN live only in a local `.dev.vars` (gitignored)
  or the Cloudflare Pages secret store. `.dev.vars.example` holds dummy values only.
- **Never paste a key or token into chat, an issue, a PR, a commit, or a file that is committed.**

---

## 7. How Claude Code should work on this repo

1. Start every task by reading: this file → the issue → the matching `docs/PLAN.md` section.
2. Stay inside the issue's scope. If you find other problems, list them in the PR description instead of fixing them.
3. Write or update **Vitest tests for any change in `src/core/`**. The required cases are in `docs/PLAN.md` §10.
4. Never invent medicine data, prices, stock, statistics or sources. If data is missing, render the honest
   empty state ("Price not available", "Stock not known") and note it in the PR.
5. Do not add a dependency, a backend, a database, a login, analytics or tracking without asking the human first.
6. Nothing in the demo path may wait on the network without a timeout and an offline fallback.
7. All UI text goes in `src/i18n/strings.ts` (Hindi first, English second).
8. Accessibility: body text ≥16 px, tap targets ≥48 px, colour is never the only signal.
9. Before saying "done": tests green, `npm run build` green, the feature works with the network off
   (DevTools → Offline), and the screen was checked at 360 px width.
10. Commit and push only when the human asks. Follow §6 exactly (human author, no AI trailers).

---

## 8. Data — what exists and where it came from

All data was collected **before** the hackathon from public sources and is documented in
`data/INGESTION_LOG.md` (whether pre-collected data / pre-written code is allowed must be confirmed with
the organisers — see `docs/PLAN.md` §15). Highlights:

| Data | Source | Size | Status |
|---|---|---|---|
| Jan Aushadhi products + MRP | PMBI product list | 2,453 rows (353 with MRP 0 = unknown) | real, public |
| National essential medicines | NLEM 2022 PDF | ~433 medicines / 937 rows | real, public |
| Free list by facility level | NHSRC facility-wise EDL (SC/PHC/CHC/DH) + AAM-PHC EML 2026 (179) | per level | real, national (UP state EDL **not public**) |
| Legal ceiling prices | NPPA ceiling list (267) + 2022 compendium (998) | — | real but **dated**; always show date |
| Brand names + compositions | Kaggle datasets | 253,973 names | unverified, name-index only |
| Curated salts | our draft | 58 salts, 883 composition keys | **demo_unverified** |
| Products for matching | built by `build_products` | 37,987 (283 JA + 37,704 brands) | **demo_unverified** |
| Do-not-substitute list | starter list | 8 salts | illustrative, unconfirmed |
| Jan Aushadhi Kendras, Lucknow | PMBI Kendra search + geocoding | 212 (mostly pincode-level accuracy) | real addresses, approx. location |
| Hospitals / pharmacies, Lucknow | OpenStreetMap | 328 / 23 | ownership is a name-based guess |
| CDSCO NSQ / spurious batch lists | CDSCO "Latest Alerts" monthly PDFs | latest 2–3 months (to fetch, #42) | real, public |
| Stock (all outlets), outlet sheets | — | — | **does not exist publicly → realistic demo data** (PLAN §5.4 D1–D4) |
| Patient taps / radar history | — | ~1,500 taps, 14 days | **demo** (D5); live demo taps on top |
| NSQ demo entries, demo strips, demo prescription | made by us | 2 entries, 2 strips, 1 slip | **demo**, fictional makers / doctor |

---

## 9. Machine-specific rules (Manoj's laptop)

- **Never write anything to the C: drive.** Its free space is almost gone. Keep caches, temp files,
  virtualenvs and downloads inside the project folder on E:.
- npm: always pass `--cache ./.npm-cache` (or set `npm_config_cache` to a folder inside the repo).
  Python libs go in `.pylibs/` via `pip install --target .pylibs --no-cache-dir`.
- Temp files go in `./tmp/` (gitignored), never `/tmp` (that maps to C:).
