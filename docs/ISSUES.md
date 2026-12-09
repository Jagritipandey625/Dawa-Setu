# Dawa Setu — Issue list v2 (#1–#47, mirrored on GitHub)

How to use:
- These issues exist on GitHub with the same numbers. `scripts/create_issues.py --sync` updates the GitHub issues
  from this file (title, body, labels, assignees) and creates any new ones in number order.
- Numbers are fixed. PRs also consume numbers on GitHub, so new issues must be created **before** opening PRs, or
  the `Depends on` lines must be fixed.
- Labels: `P0` (must have for demo) · `P1` (should have — v2: the full system) · `P2` (stretch) · `core` · `data` · `ui`
  · `ai` · `infra` · `safety` · `demo` · `docs` · `bug`.
- Owner key: **M** = Manoj, **J** = Jagriti. Ownership follows `CLAUDE.md` §5.
- Every issue's definition of done also includes the general checklist at the bottom.
- v2 (8 Dec 2026): dummy data is allowed (`docs/DECISIONS.md` D2); the trust layer is in scope (D3). Where real data
  is missing, use the realistic demo data from PLAN §5.4 and label it. If something proves infeasible, write the
  blocker and the best alternative in the issue and in `docs/DECISIONS.md` — never drop it silently.
- When you work an issue with Claude Code, tell it: *"Read CLAUDE.md, docs/PLAN.md §X and issue #N, then implement only that issue."*

---

## Phase 0 — Setup (H0–H1)

### #1 Bootstrap repo: Vite + React + TS + Tailwind + PWA + Vitest
**Owner:** M · **Labels:** P0, infra · **Depends on:** — · **Est:** 45 min · **Plan:** §7
- Vite + React 19 + TypeScript (`strict: true`, `noUncheckedIndexedAccess`). Path alias `@/` → `src/`.
- Add: tailwindcss 4 (`@tailwindcss/vite`), vite-plugin-pwa, zustand, vitest, oxlint. Use `--cache ./.npm-cache`.
- Scripts: `dev`, `build`, `preview`, `test`, `lint`, `data:build`, `data:validate`.
- Vitest picks up `src/**/*.test.{ts,tsx}` (not only `src/core/`).
- Leave the Tailwind `@theme` block in `src/index.css` empty — tokens are #3.
- Create folders from PLAN §7.1 with placeholder `index.ts`.
- Copy data inputs into `data/` per PLAN §5.1 (`products.json` as `.gz`).
- Self-host Noto Sans Devanagari via `@fontsource/noto-sans-devanagari` (bundled, no CDN, precached).
- PWA icons + manifest.
- Enable the hook: `git config core.hooksPath .githooks`.
**Acceptance:**
- [ ] `npm run dev` shows a placeholder Hindi screen with the font loaded.
- [ ] `npm run test` runs (one dummy test).
- [ ] `npm run build` works; the PWA manifest and service worker are generated.
- [ ] Jagriti can clone, `npm install --cache ./.npm-cache`, and run it.

### #2 Core type contract `src/core/types.ts`
**Owner:** M · **Labels:** P0, core · **Depends on:** #1 · **Est:** 30 min · **Plan:** §7.2
- Copy the types from PLAN §7.2 v2 exactly, including the trust-layer types (`VerificationSource`, `StockDataSource`,
  `Outlook`, `PatientSignal`, `StockOutlook`, `AskFor`, `NsqRecord`, `StripCheckResult`). JSDoc on every field.
- Export `CASCADE` from here (cascade.ts imports it).
**Acceptance:**
- [ ] Compiles; one test checks the `CASCADE` order.
- [ ] Jagriti has reviewed it (this is the core↔UI contract).
- [ ] Merged before any screen work uses real types.

### #3 Design tokens + UI primitives
**Owner:** J · **Labels:** P0, ui · **Depends on:** #1 · **Est:** 1.5 h · **Plan:** §8
- Tokens (navy/teal/amber/red/light/grey) in the `@theme` block of `src/index.css` (Tailwind 4 has no config file);
  base font size 16–18 px.
- Components in `src/ui/`:
  - `BigButton` (≥48 px, primary/secondary)
  - `DemoRibbon` ("Demo data — stock and reports are simulated")
  - `DemoTag` (small inline "Demo" tag for demo rows and demo prices)
  - `SourceChip` (label + date, tap to see source; shows `DemoTag` when `source.demo`)
  - `StockBadge` v1 (takes `Confidence` + time; colour + icon + word) — upgraded to outlooks in #40
  - `CompositionLine` (salt + strength + form + release, e.g. "Metformin 500 mg · tablet · SR")
  - `TierHeader` (①②③, tier colours)
  - `HardStopBanner`
  - `UndoToast` (one-tap undo for Got it / Not given / counter taps)
  - `Card`
  - `Footer` (link to About-AI)
- A `/#ui` page that shows all components (living style guide).
- **Desktop layout:** an `AppShell` wrapper. On screens wider than 600 px, patient screens sit in a centred, phone-width column (max ~480 px) on the light background, like WhatsApp Web. The radar (`#radar`) opts out and uses full width (see #27).
**Acceptance:**
- [ ] All components render at 320 and 360 px.
- [ ] Checked at 1366 px: patient screens stay in a centred column, nothing stretches edge to edge.
- [ ] `StockBadge` shows a different icon **and** word for each of the 3 states.
- [ ] No hard-coded UI text; all text comes from i18n (#4).

### #4 i18n strings + banned-word test
**Owner:** J · **Labels:** P0, ui, safety · **Depends on:** #1 · **Est:** 1 h · **Plan:** §4.4, CLAUDE.md §2
- `src/i18n/strings.ts`: `{ hi: {...}, en: {...} }` and a `t(key, params?)` helper. Hindi is the default. Language is stored in `localStorage`.
- Include every fixed phrase from PLAN §4.4: listed free, same composition, the five stock-badge phrases, evidence
  lines ("Store sheet updated {time}", "{n} patients got it today", "From the counter, {ago}"), "Demo", "Demo price",
  price unavailable, legal max, hard stop, strip-check results, "No live outlet feed yet — showing demo data".
- Test **T21**: scans `src/**/*.{ts,tsx}` and `strings.ts` for the banned list ("take this instead", "recommended", "best option", "equivalent", "safe to swap", "guaranteed", "100% available", "You will get it free", "fake"). Fails on any hit.
**Acceptance:**
- [ ] Toggling the Hindi/English switch switches all text.
- [ ] T21 passes and fails when a banned word is added.

### #5 Session store + step machine
**Owner:** J (Manoj reviews) · **Labels:** P0, ui · **Depends on:** #2 · **Est:** 45 min · **Plan:** §4.2
- Zustand store with `persist` to `localStorage['ds.session']`.
- State:
  - `step` (`home|capture|confirm|plan|slip|replan|summary`)
  - `facility` (Outlet|null)
  - `userLocation`
  - `rxLines: RxLine[]`
  - `planLines: PlanLine[]`
  - `stockFetchedAt` (time of the last successful live stock refresh, or null)
  - `lang`
- Actions: `setFacility`, `addRxLine`, `chooseCandidate`, `markGot(lineId, tier)`, `markNotGot(lineId)`, `undoLast`, `reset`.
- No router; `App.tsx` switches on `step`. Hash routes only for `#radar`, `#counter`, `#strip`, `#about`, `#ui`.
**Acceptance:**
- [ ] A page refresh keeps the session.
- [ ] "New prescription" resets it.
- [ ] Unit tests for `markNotGot` (status changes, nothing else) and `undoLast`.

### #34 Ask organisers + keep the decisions log
**Owner:** M · **Labels:** P0, docs · **Depends on:** — · **Est:** 15 min · **Plan:** §15
- `docs/DECISIONS.md` exists (D1–D7). Ask the organisers the open questions:
  - Is pre-written code allowed (bootstrap ready)?
  - What is the final deliverable (video length, slides, repo link)? When are the judging rounds?
- Record each answer as a new D-entry.
**Acceptance:**
- [ ] Answers recorded in `docs/DECISIONS.md`.

---

## Phase 1 — Core logic + data (H1–H11)

### #6 Exact composition key `compositionKey.ts` + tests T1–T6, T8
**Owner:** M · **Labels:** P0, core, safety · **Depends on:** #2 · **Est:** 1 h · **Plan:** §6.1
- `buildKey`, `trimScale`, `sameComposition`. `trimScale` must match the Python builder (`data/scripts/build_products.py`). Check 5.0→"5", 0.5→"0.5", 2.50→"2.5".
- Tests:
  - T1: IR≠SR
  - T2: 5≠10 mg
  - T3: succinate≠tartrate
  - T4: FDC strength differs
  - T5: order-independent
  - T6: null → null
  - T8: a null-key product is never an alternative
- Extra test: rebuild keys for 200 random products from the bundle and compare to the stored `k`.
**Acceptance:**
- [ ] All tests are green.
- [ ] 100% branch coverage of this file.

### #7 Freshness + geo `freshness.ts`, `geo.ts` + tests T10–T12
**Owner:** M · **Labels:** P0, core, safety · **Depends on:** #2 · **Est:** 45 min · **Plan:** §6.4, §6.7
- `confidenceOf(row, now)` with `now` injected; `outlet_sheet` behaves like `counter_tap`.
- `haversineKm`, `mapsUrl`, `formatDistance` ("about 4 km" when accuracy > 1 km).
- Tests:
  - T10: 11.9 h counter_tap and outlet_sheet → VERIFIED
  - T11: 12.1 h → ESTIMATED
  - T12: 72.1 h → UNKNOWN; a 1 h `patient_report` → ESTIMATED
  - null timestamp → UNKNOWN
  - Haversine distance KGMU↔Balrampur ≈ 2–3 km
**Acceptance:**
- [ ] Tests are green.
- [ ] No `Date.now()` inside `src/core` (grep check).

### #8 Data bundle builder v1 + loader
**Owner:** M · **Labels:** P0, data · **Depends on:** #1 · **Est:** 1.5 h · **Plan:** §5.5
- `scripts/data/build_bundle.py` (Python 3, stdlib only) reads `data/mvp/products.json.gz`, `compositions.json` and `safety.json`, then writes `public/data/products.min.json`, `compositions.min.json`, `safety.json` and `meta.json` (shapes in PLAN §5.5, including `files[].kind` = real/derived/demo).
- Also writes `functions/api/_data/med_ids.json` (`medicine_id → key`) for `/api/stock`.
- Keep:
  - all JA products;
  - all brand products **with a key**;
  - brands without a key: name only (`k: null`), for type-ahead → Tier 0.
- `src/data/loadBundle.ts`: fetch all JSON once, map short fields → `Product` type, build lookup maps (`byId`, `byKey`), cache in memory; convert `ageHours` → `lastUpdatedAt = loadTime − age`.
- `npm run data:build` runs the Python scripts in order (`scripts/data/build_all.py`: outlets → demo data → bundle).
**Acceptance:**
- [ ] `public/data/` gzipped total ≤ 3.5 MB (print the sizes).
- [ ] The loader returns typed products in < 1.5 s on a mid phone (DevTools 4× CPU throttle).
- [ ] `meta.json` lists every file with its kind and sources with dates.

### #9 Name matcher `nameMatcher.ts` + test T23
**Owner:** M · **Labels:** P0, core, ai · **Depends on:** #8 · **Est:** 2 h · **Plan:** §6.2
- `normalize`, trigram index (built once), weighted Levenshtein with OCR confusion pairs, strength-token agreement, top-3 with threshold 0.45.
- `search(query, limit)` for type-ahead (prefix + trigram, < 50 ms per keystroke).
- Tests:
  - T23: "Glycomet 5OO SR"
  - exact name → rank 1
  - garbage "xqzv" → `[]`
  - "Amlodipine 5" does not return 10 mg first
**Acceptance:**
- [ ] Tests are green.
- [ ] Type-ahead stays < 50 ms over the full product list (benchmark with `performance.now()`).

### #10 Free lists by facility level `build_free_lists.py`
**Owner:** M · **Labels:** P0, data, safety · **Depends on:** #8 · **Est:** 1.5 h · **Plan:** §5.2
- Input: `data/clean/nlem2022_split.csv` (levels P/S/T, components, form, release) and `data/clean/aam_phc_eml.csv`.
- Map NLEM levels to facility levels:
  - P → PHC, CHC, DH, MC
  - S → CHC, DH, MC
  - T → MC
  - AAM EML → PHC
- Map each row to salt ids (via `data/salts.json` + `names.py`). With strength → exact key. Without strength → `match: "molecule_form"` with `saltId|form|release`.
- Output `public/data/free_lists.json`: `key → [{level, source, sourceRef, match}]`.
- Print a coverage report: how many of the 883 keys are listed at each level.
**Acceptance:**
- [ ] The amlodipine 5 mg tablet IR key is listed at PHC (NLEM P).
- [ ] The coverage report is in the PR description.
- [ ] No row is guessed; unmatched rows go to `data/free_lists_unmatched.csv`.

### #11 Government free lookup `govtFree.ts` + tests T19, T20
**Owner:** M · **Labels:** P0, core, safety · **Depends on:** #6, #10 · **Est:** 1 h · **Plan:** §6.3
- `listedFree(key, level, freeLists)` and `counterSlip(product, level, freeLists, bundle)` → `AskFor` (`{ genericName, strength, form, release, jaProductName }`).
- Handle `molecule_form` matches (label only; never used to suggest an alternative).
- Tests:
  - T19: brand → generic fields filled
  - T20: DH-only key at PHC → not listed
  - DNS product → `askFor` = exact prescribed product, `jaProductName: null`
**Acceptance:**
- [ ] Tests are green.
- [ ] No UI strings in core; the UI renders `AskFor` through i18n.

### #12 Cascade `cascade.ts` + tests T7, T9, T16, T17, T18
**Owner:** M · **Labels:** P0, core, safety · **Depends on:** #6, #7, #11, #39 (stub outlook until #39 lands) · **Est:** 1.5 h · **Plan:** §6.5
- `buildMedicinePlan(rxLine, ctx)` → `PlanLine`, where ctx = facility, location, bundle, merged stock, signals, now.
- Tier order is the constant `CASCADE` imported from `types.ts`.
- `govt.counter` = the chosen facility's DDC as a `RankedOutlet` (stock + outlook), or null.
- Tier ② includes the facility's `lowCostOnCampus` (if any) before the nearest Kendras.
- Outlet ranking within a tier: outlook → confidence → distance (PLAN §6.5).
- Saving is computed only when both prices are non-null.
- Tests:
  - T7: warfarin hard stop → `ja`/`private` null
  - T9: Tier-0 product
  - T16: unknown medicine
  - T17: null price stays null
  - T18: a nearer and cheaper private shop is still tier ③
**Acceptance:**
- [ ] Tests are green.
- [ ] A function-level doc comment explains the order rule.

### #13 Outlets: government facilities (curated) + Jan Aushadhi + private
**Owner:** M · **Labels:** P0, data · **Depends on:** #8 · **Est:** 1.5 h · **Plan:** §5.3
- `scripts/data/curate_govt_facilities.py` produces `data/govt_facilities_lucknow.csv`: 15–25 Lucknow government facilities with level (MC/DH/CHC/PHC), lat/lng (from OSM rows), `osm_id` and `ownership_source`. Include KGMU (MC, HRF counters, with the source URL from the research doc), Balrampur, Civil/SPM, Lohia, Lok Bandhu, Ram Sagar Mishra, Bhaurao Deoras, Rani Laxmi Bai, plus CHCs/UPHCs found in OSM.
- `lowCostOnCampus`: KGMU HRF (verified source) + any JA Kendra whose PMBI address names a government hospital campus (derived, with the Kendra as source).
- Merge with the 212 JA Kendras (`error_radius_km` → `locationAccuracyKm`) and the private pharmacies → `public/data/outlets.json`.
- Add a Hindi name for the government facilities.
**Acceptance:**
- [ ] Every outlet is inside the Lucknow bbox and has a source.
- [ ] Government facility levels are filled.
- [ ] `lowCostOnCampus` comes only from a source (verified or derived from the Kendra list).

### #14 Realistic demo data: stock + patient-tap history `make_demo_data.py`
**Owner:** M · **Labels:** P0, data, demo · **Depends on:** #13, #30 · **Est:** 2 h · **Plan:** §5.0, §5.4
- `scripts/data/make_demo_data.py` (stdlib, fixed seed 20261208) generates, with the realism rules of PLAN §5.4:
  - **D1** govt DDC stock per facility × free-list key (in-stock share by level, clustered stock-outs);
  - **D2** JA Kendra stock (top-200 JA products ≈ 90% in stock, others ≈ 50%, ~10% of Kendras stale);
  - **D3** private store stock (mostly `patient_report`);
  - **D5** `radar.seed.json`: ~1,500 anonymous taps over 14 days, OPD-hour and weekday patterns, 4–6 hotspots;
  - **D7** demo prices only for demo medicines that have none (`priceSource: 'demo'`).
- Outputs `public/data/stock.demo.json` and `public/data/radar.seed.json`, each with `"_demo": true` and registered in `meta.json` as `kind: 'demo'`.
- Print a summary (rows per outlet kind, in-stock share per level, freshness mix) for the PR.
**Acceptance:**
- [ ] The demo path shows all three freshness states, all four outlooks, and one patient_report.
- [ ] Re-running gives byte-identical output (fixed seed).
- [ ] The radar seed shows at least 4 clear hotspots.

### #19 Patient signals `signals.ts` + test T22
**Owner:** M · **Labels:** P0, core · **Depends on:** #2 · **Est:** 45 min · **Plan:** §6.8
- `record({facilityId, key, status: 'got'|'not_given', now})` → appends a `PatientSignal` (exactly five fields) to `localStorage['ds.signals']` and returns it for the sync queue (#41).
- `toEvidence(signals, outletId, key)` → evidence pieces for the confidence engine (#39).
- `aggregate(seed, local, remote, now, days=7)` → `[{facilityId, key, notGiven, got, last}]`.
- Test T22: Not given stores a signal; aggregate counts correctly; old signals drop out.
**Acceptance:**
- [ ] Tests are green.
- [ ] No location or user data is stored.

### #20 Re-plan with fewest stops `planner.ts` + test T24
**Owner:** M · **Labels:** P1, core · **Depends on:** #12, #14, #39 · **Est:** 1.5 h · **Plan:** §6.6
- Greedy set cover over JA (then private for leftovers), max 3 stops, using outlook `recently_in` (then `mixed`).
- Leftovers → "Stock not known — ask at a nearby Kendra" + the nearest 3 Kendras.
- Test T24; plus a test that private is used only when JA can't cover a line.
**Acceptance:**
- [ ] Tests are green.
- [ ] Runs in < 50 ms for 10 lines × 250 outlets.

---

## Phase 1 — Screens (H1–H11, Jagriti; mocked data until core lands)

### #15 S1 Home + facility picker
**Owner:** J · **Labels:** P0, ui · **Depends on:** #3, #4, #5 · **Est:** 1.5 h · **Plan:** §4.3 S1
- Title, tagline, and big buttons: "Take a photo of the prescription" (primary), "Type the medicine name", and a smaller "Check a medicine strip" (→ `#strip`).
- "Which hospital are you at?":
  - With location: the 5 nearest government facilities (from `outlets.json`, `kind: 'govt'`).
  - Without location: a searchable list.
  - Show the facility level as a chip (e.g. "CHC").
- Location permission is asked only on tap, with a one-line reason in Hindi.
- `DemoRibbon` and footer.
**Acceptance:**
- [ ] Location denied → picker still works (T15).
- [ ] The selected facility is stored in the session.
- [ ] Works offline.

### #16 S3 Confirm medicines (human gate 1)
**Owner:** J · **Labels:** P0, ui, safety · **Depends on:** #5, #9 (mock until ready) · **Est:** 2 h · **Plan:** §4.3 S3
- One card per line: the raw text as read, then **3 candidate chips** (none pre-selected) showing the name, `CompositionLine` and a Tier-0 marker.
- "None of these → type the name" opens type-ahead (debounced search).
- Add or remove lines. A "Next" button is enabled only when every line has a chosen product or is marked "skip".
**Acceptance:**
- [ ] No chip is ever pre-selected.
- [ ] Score < 0.45 → no chips, type-ahead open.
- [ ] Tier-0 choice shows "Composition not known — show this to the pharmacist".
- [ ] Keyboard works for type-ahead.

### #17 S4 Medicine plan cards
**Owner:** J · **Labels:** P0, ui, safety · **Depends on:** #3, #12 (mock until ready) · **Est:** 2 h · **Plan:** §4.3 S4
- One card per `PlanLine`:
  - header: prescribed name + `CompositionLine`;
  - ① govt: "Listed as free (CHC level)" + SourceChip, or "Not on the free list for this level"; plus the facility counter's `StockBadge` (`govt.counter`);
  - ② low-cost: on-campus HRF/JA (if any), JA product, ₹/unit, saving, nearest Kendra's `StockBadge`;
  - ③ private: "Legal maximum price" + date.
- `hardStop` → `HardStopBanner` only (no tiers ② ③ rendered at all).
- Disclaimer line: "National list — UP's list may differ".
- Button: "Counter slip" → S5.
**Acceptance:**
- [ ] Tier order never changes.
- [ ] Null price → "Price not available" (T17); demo price shows the "Demo price" chip.
- [ ] No ✅ next to alternatives.
- [ ] Every number has a SourceChip.

### #18 S5 Counter slip + Got it / Not given
**Owner:** J · **Labels:** P0, ui · **Depends on:** #17, #19 · **Est:** 1.5 h · **Plan:** §4.3 S5
- Large-type list (20–24 px) titled "Ask for these medicines at the counter": `AskFor` fields, with the doctor-written brand in small text.
- Each row has two big buttons: **Got it** and **Not given** — one tap, instant state change, `UndoToast`. Both call `signals.record()`.
- When all lines are answered:
  - any "Not given" → S6;
  - else → S7.
**Acceptance:**
- [ ] Readable at arm's length on a 360 px phone.
- [ ] Undo restores the line and removes the signal.
- [ ] State survives a refresh. Works offline.

### #21 S6 Remaining plan (re-plan screen)
**Owner:** J · **Labels:** P0, ui · **Depends on:** #18, #20 (until #20: list the nearest Kendras per line) · **Est:** 2 h · **Plan:** §4.3 S6, §3
- Only the "Not given" lines, then stops in order ("In one trip"). For each stop show:
  - outlet name, distance (approximate if needed);
  - `StockBadge` v2 per medicine (#40);
  - ₹/unit;
  - "Open in Maps" (Google Maps link).
- On-campus HRF/JA card first if the facility has one.
- Private section last, under a ③ header.
- "Refresh stock" button (calls #38; shows "updated {time}" or "No live feed — showing demo data").
- Complaint info card: "Free-list medicine not given? National health helpline 104".
- For each line: "Got it (Jan Aushadhi)", "Got it (private)", or "Not yet" — each records a signal at that outlet.
**Acceptance:**
- [ ] The word "Available" appears only on `recently_in` + VERIFIED badges.
- [ ] Maps links open.
- [ ] The private section is never shown above JA.

### #22 S7 Trip summary
**Owner:** J · **Labels:** P1, ui · **Depends on:** #21 · **Est:** 45 min · **Plan:** §4.3 S7
- Counts: free / JA / private / not yet.
- "≈ ₹X saved" only from lines with both prices.
- "Shared anonymously with the department" (with a Demo tag).
- Buttons: "Check a medicine strip" (→ `#strip`) and "New prescription".
**Acceptance:**
- [ ] No saving is shown when prices are missing.
- [ ] Reset works.

---

## Phase 2 — Trust layer: live stock, confidence, counter mode, radar (H8–H15)

### #36 Outlet stock sheet format + 3 sample sheets
**Owner:** J (Manoj generates the CSVs) · **Labels:** P1, data, demo · **Depends on:** #8 · **Est:** 1 h · **Plan:** §5.4 D4, §7.5
- `docs/STOCK_SHEET_FORMAT.md`: the one-page format we give an outlet — the columns of our field kit's stock sheet (`data/field/pharmacy_stock_template.xlsx`) with a leading `medicine_id` (PLAN §5.4 D4), an example, and how to share read access ("anyone with the link can view").
- Done by Manoj (#14): `make_demo_data.py` writes `data/demo/sheets/{ja_kendra_balrampur_campus,hospital_ddc_balrampur,private_store_nearest}.csv` (85–130 realistic rows each; `medicine_id` from our product list; roles only). Re-run with `--anchor "<demo date> <time>"` before importing so the rows read "this morning".
- Jagriti: import the three CSVs into three Google Sheets on a team account, set "anyone with the link can view", and send Manoj the sheet ids (not secret, but keep them out of public chats).
**Acceptance:**
- [ ] Three sheets readable by link; ids recorded in the `STOCK_SHEETS` config (#37).
- [ ] Every `medicine_id` exists in `med_ids.json` (validator rule 9).
- [ ] The format doc fits on one page.

### #37 Server functions: `/api/stock` (Sheets) + `/api/stock/tap` (KV)
**Owner:** M · **Labels:** P1, infra, data · **Depends on:** #8, #36 · **Est:** 2 h · **Plan:** §7.5, §7.6
- `wrangler.toml` with the KV binding `DS_KV`; wrangler state/cache inside the repo folder.
- `functions/api/stock.ts`: read each sheet in `STOCK_SHEETS` via Sheets API v4 `values.get` with `SHEETS_API_KEY` (Pages secret), in parallel, 3.5 s timeout each; map `medicine_id` → key via `_data/med_ids.json`; drop invalid rows (count them); merge KV counter taps; 30 s edge cache; `204` on total failure.
- `functions/api/stock/tap.ts`: `POST {outletId, key, status}` + `COUNTER_PIN` → KV `tap:<outletId>:<key>` with server time, TTL 7 days.
- Tests (Vitest, pure helpers in `functions/api/_lib/`): row validation, T36 (unknown id dropped).
- `.dev.vars.example` lists every env var with dummy values (never real keys).
**Acceptance:**
- [ ] Works locally with `wrangler pages dev`; editing a sample sheet cell shows up within ~30 s.
- [ ] Without `SHEETS_API_KEY` it returns 204 quickly; the app keeps working.
- [ ] No key appears in `dist/` (grep).

### #38 Live stock client `liveStock.ts` + merge `stockMerge.ts` + test T35
**Owner:** M · **Labels:** P1, core, data · **Depends on:** #37, #39 · **Est:** 1 h · **Plan:** §6.10
- `src/data/liveStock.ts`: `refresh()` → GET `/api/stock` with a 4 s `AbortController` timeout; cache in `localStorage['ds.stock']` with `fetchedAt`; auto-refresh once on app start when online; expose `stockFetchedAt` to the store.
- `src/core/stockMerge.ts`: merge live sheet rows → counter taps → demo rows per `(outletId, key)` (PLAN §6.10); everything is still evidence for #39.
- Test T35.
**Acceptance:**
- [ ] Offline: uses the cache, then demo data; never blocks a screen.
- [ ] "Refresh stock" on S6 updates badges without a reload.

### #39 Confidence engine `stockScore.ts` + tests T25–T29
**Owner:** M · **Labels:** P1, core, safety · **Depends on:** #7 · **Est:** 1 h · **Plan:** §6.9
- Pure function, injected `now`: evidence → `StockOutlook` (`outlook`, `confidence`, `strength` 1–5, `newest`, `lines`).
- Weights and half-lives exactly as PLAN §6.9; `confidence` from `confidenceOf(newest)`.
- Badge-word mapping helper `badgeKind(outlook)` → one of five i18n keys (PLAN §4.4).
- Tests T25–T29, plus: "Available" kind only when `recently_in` + VERIFIED.
**Acceptance:**
- [ ] Tests are green; 100% branch coverage.
- [ ] No `Date.now()` in the file.

### #40 StockBadge v2 + "How do we know?" sheet
**Owner:** J · **Labels:** P1, ui, safety · **Depends on:** #3, #4, #39 (mock until ready) · **Est:** 1.5 h · **Plan:** §4.4, §6.9, §8
- `StockBadge` takes a `StockOutlook`: one badge (colour + icon + word from `badgeKind`), the time ago, one evidence line, and a `DemoTag` when `newest.dataSource !== 'live_sheet'`.
- Tap the badge → `HowWeKnowSheet` (bottom sheet): each evidence line with source and time, the 1–5 strength in words ("strong / some / weak evidence"), and one sentence on how the badge is decided. No percentages.
- Used on S4, S6 and in counter mode.
**Acceptance:**
- [ ] All five badge kinds render with distinct icon + word at 320 px.
- [ ] "Available" never renders unless `recently_in` + VERIFIED (prop-level guard).
- [ ] The sheet opens and closes with one tap; works offline.

### #41 Signals sync `/api/signal` (KV) + test T30
**Owner:** M · **Labels:** P1, infra, core · **Depends on:** #19, #37 · **Est:** 1 h · **Plan:** §6.8, §7.6
- `functions/api/signal.ts`: `POST` accepts exactly the five `PatientSignal` fields (rejects extra fields, 400); `GET ?days=7` returns aggregated counts by facility × key. In-memory per-IP rate limit; no IP stored.
- `src/data/signalsSync.ts`: queue signals in localStorage, flush when online (with timeout), fetch aggregates for the radar.
- Test T30 (client shape + server rejects extra fields).
**Acceptance:**
- [ ] A Not given on phone A appears in the GET aggregate within 10 s.
- [ ] Offline taps are sent later, once.

### #27 S9 Department shortage radar (`#radar`)
**Owner:** J · **Labels:** P1, ui, demo · **Depends on:** #19, #14, #41 (this-device only until #41) · **Est:** 2 h · **Plan:** §4.3 S9, §6.8
- Label demo report counts in each row and explain the data below the list.
- Top-10 shortages (facility × medicine, "Not given" count over the last 7 days, last seen), trend vs previous 7 days.
- Facility filter (by level). Simple CSS bar list (no chart library).
- Live: polls `/api/signal` every 10 s when online; merges seed + remote + this device; a new tap animates its count once.
- **Desktop layout:** full width on screens wider than 600 px (table + bars side by side); still usable at 360 px (stacked).
**Acceptance:**
- [ ] Each demo report count has a visible Demo tag.
- [ ] Works offline (seed + this device).
- [ ] A "Not given" on another phone raises its count within ~10 s (two-device test).
- [ ] Checked at 1366 px (full-width layout) and 360 px (stacked).

### #33 S10 Counter mode (`#counter`)
**Owner:** J · **Labels:** P1, ui, demo · **Depends on:** #14, #37, #40 · **Est:** 1.5 h · **Plan:** §4.3 S10, §7.6
- Enter the demo PIN → pick an outlet → list of its medicines with current `StockBadge` → one tap "In stock" / "Out" (+ `UndoToast`).
- Each tap: POST `/api/stock/tap` (4 s timeout, queued offline) and a local row (`verificationSource: 'counter_tap'`, `dataSource: 'counter_mode'`, `lastUpdatedAt: now`).
- The patient view shows VERIFIED "From the counter, just now" after "Refresh stock".
**Acceptance:**
- [ ] Labelled "Demo counter mode".
- [ ] A tap on phone B shows on phone A after refresh (two-device test).
- [ ] Works offline (queues and shows "will send when online").

---

## Phase 3 — Strip check (H15–H18)

### #42 CDSCO NSQ lists → `nsq.json` (`parse_nsq.py`)
**Owner:** M · **Labels:** P1, data, safety · **Depends on:** #8 · **Est:** 2 h · **Plan:** §5.7, §5.4 D6
- Download the latest 2–3 monthly CDSCO NSQ/spurious alert PDFs (central + state lists) from the CDSCO "Latest Alerts" page into `data/raw/` (public data; generic client name). Note URLs and dates in `data/INGESTION_LOG.md`.
- Parse with pdfplumber (installed into `.pylibs/`, `--no-cache-dir`) → `NsqRecord` rows; unparsable rows → `data/nsq_unparsed.csv`; never guess.
- Add the D6 demo entries (2 rows, fictional manufacturers, `demo: true`) matching the printed demo strip (#47).
- `meta.json.nsqMonths` lists covered months.
- **Blocker plan:** if a month won't parse cleanly within 2 h, ship what parsed + D6 and record it in `docs/DECISIONS.md`.
**Acceptance:**
- [ ] At least one real month parsed (row count in the PR vs the count CDSCO states).
- [ ] Validator rule 8 passes (no real manufacturer marked demo).

### #43 Strip check core `stripCheck.ts` + tests T31–T34
**Owner:** M · **Labels:** P1, core, safety · **Depends on:** #2, #42 · **Est:** 1 h · **Plan:** §6.11
- `checkStrip({product, batchNo, manufacturer}, nsq)` → `StripCheckResult`. Batch normalisation, exact batch match plus product or maker agreement (fuzzy ≥ 0.6), `need_more` when only a batch is given.
- Tests T31–T34.
**Acceptance:**
- [ ] Tests are green.
- [ ] No result path returns or implies "safe", "genuine" or "fake".

### #44 S11 Check a strip (`#strip`) — manual entry
**Owner:** J · **Labels:** P1, ui, safety · **Depends on:** #3, #4, #43 (mock until ready) · **Est:** 1.5 h · **Plan:** §4.3 S11, §4.4
- Big "Take a photo of the strip" button (wired in #45; until then hidden behind a flag) and three large fields: product, batch no (example placeholder, uppercase keyboard), maker.
- Result card: `flagged` → amber "Pause and ask the pharmacist" with category, month, reason, lab and SourceChip; `no_match` → neutral "Not on the lists we checked ({months}). This is not a guarantee."; `need_more` → ask for product or maker.
- Shows the covered months from `meta.json` at the top.
**Acceptance:**
- [ ] Never red, never "fake" (T21 covers copy).
- [ ] Works offline.
- [ ] Usable one-handed at 320 px.

### #45 Strip photo OCR (`/api/ocr` strip mode) + pre-fill
**Owner:** M · **Labels:** P2, ai · **Depends on:** #23, #44 · **Est:** 1.5 h · **Plan:** §7.3
- Add `mode: 'strip'` to `/api/ocr` with the strip prompt; returns nullable fields.
- S11: photo → compress → POST (4 s timeout) → pre-fill the three fields → the user confirms or edits, then checks.
- Small/embossed batch text → "Couldn't read the batch — type it"; retake is one tap.
**Acceptance:**
- [ ] Timeout/garbage → manual entry with the message; no crash.
- [ ] The photo is not stored.
- [ ] Cut first if late (record in DECISIONS.md).

---

## Phase 4 — AI, deploy, polish (H12–H18)

### #23 Gemini OCR proxy `functions/api/ocr.ts`
**Owner:** M · **Labels:** P1, ai, infra · **Depends on:** #1 · **Est:** 1.5 h · **Plan:** §7.3
- Cloudflare Pages Function.
- POST `{imageBase64, mode: 'rx'}` → calls Gemini with the PLAN §7.3 prompt, `temperature: 0`, JSON response.
- Returns `{lines:[{text,strength,form}]}`.
- Upstream timeout 3.5 s; reject bodies > 2 MB; no logging of the image.
- Key and model from env (`GEMINI_API_KEY`, `GEMINI_MODEL`); listed in `.dev.vars.example` (no real key).
**Acceptance:**
- [ ] Works locally with `wrangler pages dev` (cache/config inside the repo folder).
- [ ] Without a key it returns a 503 quickly.
- [ ] The key never appears in the client bundle (grep `dist/`).

### #24 S2 Photo capture + OCR wiring + fallback
**Owner:** M (screen file in `src/screens/` by agreement with J) · **Labels:** P1, ai, ui · **Depends on:** #16, #23 · **Est:** 1.5 h · **Plan:** §4.3 S2
- `<input type="file" accept="image/*" capture="environment">`.
- Compress on a canvas to ≤1600 px JPEG at quality 0.8 (shared helper reused by #45).
- POST with an 8 s `AbortController` timeout (DECISIONS D10; was 4 s).
- Each OCR line → `nameMatcher.top3` → S3 cards.
- Timeout, error or offline → S3 with type-ahead open and the message "Couldn't read the photo — type the name".
**Acceptance:**
- [ ] T14: garbage or a timeout never crashes.
- [ ] The photo is not stored anywhere (not in localStorage).
- [ ] The spinner text is in Hindi.

### #25 Deploy to Cloudflare Pages + offline PWA check
**Owner:** M · **Labels:** P0, infra · **Depends on:** #1 (redeploy after merges) · **Est:** 1 h · **Plan:** §7.4
- Connect the GitHub repo to Cloudflare Pages: build `npm run build`, output `dist`. Set `GEMINI_API_KEY`, `SHEETS_API_KEY`, `STOCK_SHEETS`, `COUNTER_PIN` as secrets/vars and bind KV `DS_KV` in the dashboard (never in the repo).
- Workbox precaches the shell, font and `public/data/*`; `/api/*` is never precached.
- Test on a real Android phone:
  - install;
  - airplane mode;
  - cold start;
  - full type-ahead journey (T13).
- **Deploy early:** first deploy before **H12** (even a half-built app), so phone-only problems surface early.
- **Fast first screen:** the home screen renders before the medicine data finishes loading; the data loads in the background with a small "loading medicines…" state.
- **Fast search on cheap phones:** build the name search index once at load (or precompute it in `npm run data:build`), never per keystroke.
- **Update hygiene:** after each deploy, open the app on the demo phones and close/reopen once so the new service worker takes over.
- Test once on an iPhone (Safari → Share → Add to Home Screen) if one is available; note any differences in the PR.
**Acceptance:**
- [ ] A public URL works on 4G.
- [ ] T13 passes on the phone.
- [ ] Lighthouse (mobile preset) performance ≥ 85; PWA installable.
- [ ] First load < 5 s with "Fast 4G" throttling.
- [ ] Type-ahead responds within 100 ms per keystroke with 4× CPU throttling.
- [ ] First deploy done before H12.
- [ ] iPhone result noted (or "no iPhone available").
- [ ] The URL is in the README.

### #26 S8 About AI, data & what's real
**Owner:** J · **Labels:** P0, ui, docs · **Depends on:** #3, #8 · **Est:** 1.5 h · **Plan:** §9, §16
- Sections:
  - what AI does / never does (table, includes strip OCR);
  - the two human gates;
  - **"What's real" status table** (PLAN §16): feature · logic (implemented) · data today (real / demo) · needs for real-world use — rendered from `meta.json` + a small static map;
  - the data sources list from `meta.json` (name, date, link, real/demo);
  - how the stock badge is decided (short version of "How do we know?");
  - privacy (no login, photos not stored, signals anonymous — five fields);
  - limits ("not pharmacist-verified", "national lists, UP's may differ", "strip check is not a guarantee").
- Linked from every footer and `#about`.
**Acceptance:**
- [ ] Readable in Hindi and English.
- [ ] Every source has a date and a real/demo label.

### #28 Data validator `validate_bundle.py`
**Owner:** M · **Labels:** P1, data, safety · **Depends on:** #8, #10, #13, #14, #36, #42 · **Est:** 1 h · **Plan:** §5.6
- Implement all 10 rules of PLAN §5.6. Exit 1 on failure with a clear message.
- `npm run data:validate`; run it in the PR checklist.
**Acceptance:**
- [ ] Passes on the current bundle.
- [ ] Fixtures fail as expected: a 0 price; a real manufacturer marked demo; an unknown sheet `medicine_id`.

### #29 Parse the NHSRC facility-wise EDL into free lists
**Owner:** M · **Labels:** P1, data · **Depends on:** #10 · **Est:** 2 h · **Plan:** §5.2
- Parse `data/raw/nhsrc_facility_wise_edl.pdf` (46 pages; SC/PHC/CHC/DH sections) with pdfplumber/pypdf, installed into `.pylibs/`.
- Add rows to `free_lists.json` with `source: "NHSRC_EDL"`. Unmatched rows go to a CSV.
- If it can't finish by H18: record the blocker in DECISIONS.md; NLEM levels remain the free-list source.
**Acceptance:**
- [ ] Coverage report shows the added keys per level.
- [ ] No regression in #10 tests.

### #46 Usability check: first-time Hindi user, one hand, 320/360 px, offline
**Owner:** J · **Labels:** P1, ui, demo · **Depends on:** #21, #33, #44 · **Est:** 45 min · **Plan:** §8
- Ask 2–3 people who haven't seen the app (classmates, family — no real patient data) to do: the main journey, reading a stock badge and "How do we know?", a strip check. Observe silently; note where they hesitate.
- Check every screen at 320 and 360 px, one-handed, in Hindi, with DevTools Offline.
- File each problem as a `bug` issue; fix P0 ones.
**Acceptance:**
- [ ] Notes pasted in the issue (no personal details).
- [ ] Each tester completed the main journey without help.

---

## Phase 5 — Demo, video, deck (H15–H24)

### #30 Demo prescription + demo data check
**Owner:** M + J · **Labels:** P0, demo · **Depends on:** #8 · **Est:** 45 min (do early, H2–H3) · **Plan:** §12.2
- The demo lines are generated in `data/demo/demo_cases.json` (#14; PLAN §12.2): Glycomet 500 SR, Amlopres 5, Telma 40, Lipvas 10, Thyronorm 50 mcg (+ optional pantoprazole 40 tablet) at Balrampur Hospital. Check them in the app and change them here if a line doesn't read well.
- Write them on a synthetic prescription (paper, our own handwriting, fictional doctor, no real hospital letterhead) and photograph it.
- Save the photo in `docs/demo/` (synthetic only).
- Copy the product ids, keys and intended states from `demo_cases.json` into `docs/DEMO_SCRIPT.md` with the tap-by-tap demo steps.
**Acceptance:**
- [ ] Each line resolves through type-ahead.
- [ ] Each shows the expected tier ① status and stock badge.
- [ ] Levothyroxine shows the hard stop.

### #47 Demo strips + live-demo script
**Owner:** J · **Labels:** P1, demo · **Depends on:** #42, #36 · **Est:** 45 min · **Plan:** §12.2, §5.4 D6/D8
- Make two mock strip labels (printed sticker on a blank/empty strip): product, batch no, mfg/exp dates, **fictional** maker. Strip A matches a D6 demo NSQ entry; strip B matches nothing.
- Add to `docs/DEMO_SCRIPT.md` the live steps: which sample-sheet cell to edit, which counter tap to make on phone B, which Not given to tap for the radar, and the strip order.
**Acceptance:**
- [ ] Strip A → "pause" card; strip B → "not a guarantee" card (manual entry and, if #45 ships, photo).
- [ ] The script has been rehearsed once end to end on two devices.

### #31 Video (4–5 min) + demo script
**Owner:** J (M records the screen) · **Labels:** P0, demo · **Depends on:** #25, #30, #47 · **Est:** 2 h · **Plan:** §12.3
- Follow PLAN §12.3. Record the phone screens (Android screen record) plus voice-over in Hindi/English.
- Show:
  - airplane mode;
  - hard stop;
  - SR≠IR;
  - Not given → re-plan;
  - sheet edit + counter tap changing a badge, and "How do we know?";
  - radar updating from a tap, with the report labelled;
  - strip check (both results);
  - About-AI and the "what's real" table.
- Export 1080p MP4 and keep a backup copy on both laptops.
**Acceptance:**
- [ ] ≤ 5 min.
- [ ] Every number on screen is from PLAN §1.
- [ ] Demo labels are visible.

### #32 Pitch deck fixes
**Owner:** J · **Labels:** P0, docs, demo · **Depends on:** — · **Est:** 1 h · **Plan:** §14.1, §1
- Apply all fixes in PLAN §14.1, including the stock, strip and radar slide wording.
- Restructure the story as government-free first.
- Add an architecture slide (PLAN §7), a Responsible AI slide (§9), a "what's real" slide (§16) and a scale-path slide (§14).
**Acceptance:**
- [ ] No unverified number remains.
- [ ] Manoj has reviewed it.

### #35 Bug bash + manual test checklist (T13–T17, two-device tests)
**Owner:** M + J · **Labels:** P0, demo · **Depends on:** feature freeze (H18) · **Est:** 1.5 h
- Run on two real phones:
  - T13 airplane cold boot;
  - T14 OCR garbage (prescription and strip);
  - T15 location denied;
  - T16 unknown medicine;
  - T17 null price;
  - live stock: sheet edit → refresh; counter tap → refresh; `/api/stock` down → demo fallback;
  - radar: tap on phone A → count on phone B;
  - strip A and strip B;
  - 320/360 px layout; Hindi rendering; the banned-word test.
- File each bug as a new issue labelled `bug`; fix only P0 bugs after code freeze (H21).
**Acceptance:**
- [ ] Checklist results are pasted into the issue.
- [ ] Zero open P0 bugs at H21.

---

## General definition of done (every issue)
- [ ] Branch `feat/<#>-name` (or `fix/`, `data/`, `docs/`); PR to `main` with `Closes #<n>`.
- [ ] `npm run test` and `npm run build` are green; `npm run data:validate` is green if data changed.
- [ ] No rule in `CLAUDE.md` §2–§3 is broken (wording, tier order, freshness, null prices, demo labels).
- [ ] UI checked at 320/360 px, in Hindi, with the network off (if it is on the demo path).
- [ ] Commit author is the human; no AI co-author trailer; no "Generated with" line in the PR.
- [ ] The other teammate has reviewed it; squash-merge.

## Summary by owner
| Manoj | Jagriti |
|---|---|
| #1 bootstrap · #2 types · #34 organisers/decisions | #3 UI primitives · #4 i18n + T21 · #5 store |
| #6 key · #7 freshness/geo · #8 bundle · #9 matcher | #15 S1 · #16 S3 · #17 S4 |
| #10 free lists · #11 govtFree · #12 cascade | #18 S5 · #21 S6 · #22 S7 |
| #13 outlets · #14 demo data · #19 signals · #20 planner | #26 About + what's real · #27 radar (live) |
| #37 stock/tap functions · #38 live client · #39 confidence · #41 signal sync | #36 sheet format + sample sheets · #40 StockBadge v2 · #33 counter mode |
| #42 NSQ parse · #43 strip core · #45 strip OCR | #44 S11 strip · #47 demo strips + script · #46 usability |
| #23 Gemini proxy · #24 S2 OCR · #25 deploy · #28 validator · #29 NHSRC | #31 video · #32 deck |
| #30 demo data + #35 bug bash (both) | #30 + #35 (both) |
