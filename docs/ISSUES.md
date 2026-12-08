# Dawa Setu — Issue list (create these on GitHub in NUMBER order #1 → #35 so the numbers match)

How to use:
- Create each issue with the **title**, **labels** and **assignee** shown, and paste the body (everything under the title).
- Numbers (#1…#35) assume the repo has **no issues/PRs yet** and issues are created in **numeric** order (the file is
  grouped by phase, so #34 appears early — still create it 34th). PRs also consume numbers, so create all issues
  before opening any PR. If the numbers drift, fix the `Depends on` lines.
- Labels to create first: `P0` (must have for demo) · `P1` (should have) · `P2` (stretch) · `core` · `data` · `ui`
  · `ai` · `infra` · `safety` · `demo` · `docs`.
- Owner key: **M** = Manoj, **J** = Jagriti. Ownership follows `CLAUDE.md` §5.
- Every issue's definition of done also includes the general checklist at the bottom.
- When you work an issue with Claude Code, tell it: *"Read CLAUDE.md, docs/PLAN.md §X and issue #N, then implement only that issue."*

---

## Phase 0 — Setup (H0–H1)

### #1 Bootstrap repo: Vite + React + TS + Tailwind + PWA + Vitest
**Owner:** M · **Labels:** P0, infra · **Depends on:** — · **Est:** 45 min · **Plan:** §7
- `npm create vite@latest . -- --template react-ts` (in the repo root, keep the existing docs).
- Add: tailwindcss, vite-plugin-pwa, zustand, vitest, @vitest/ui (optional). Use `--cache ./.npm-cache`.
- TS `strict: true`. Path alias `@/` → `src/`.
- Scripts: `dev`, `build`, `preview`, `test`, `data:build`, `data:validate`.
- Create folders from PLAN §7.1 with placeholder `index.ts`.
- Copy data inputs into `data/` per PLAN §5.1 (`products.json` as `.gz`).
- Self-host Noto Sans Devanagari woff2 in `public/fonts/`.
- Enable the hook: `git config core.hooksPath .githooks`.
**Acceptance:**
- [ ] `npm run dev` shows a placeholder Hindi screen with the font loaded.
- [ ] `npm run test` runs (one dummy test).
- [ ] `npm run build` works; the PWA manifest and service worker are generated.
- [ ] Jagriti can clone, `npm install --cache ./.npm-cache`, and run it.

### #2 Core type contract `src/core/types.ts`
**Owner:** M · **Labels:** P0, core · **Depends on:** #1 · **Est:** 20 min · **Plan:** §7.2
- Copy the types from PLAN §7.2 exactly. Add JSDoc on every field. Export `CASCADE`.
**Acceptance:**
- [ ] Compiles.
- [ ] Jagriti has reviewed it (this is the core↔UI contract).
- [ ] Merged before any screen work uses real types.

### #3 Design tokens + UI primitives
**Owner:** J · **Labels:** P0, ui · **Depends on:** #1 · **Est:** 1.5 h · **Plan:** §8
- Tailwind theme with tokens (navy/teal/amber/red/light/grey); base font size 16–18 px.
- Components in `src/ui/`:
  - `BigButton` (≥48 px, primary/secondary)
  - `DemoRibbon` ("Demo data · not pharmacist-verified")
  - `SourceChip` (label + date, tap to see source)
  - `StockBadge` (takes `Confidence` + time; colour + icon + word)
  - `CompositionLine` (salt + strength + form + release, e.g. "Metformin 500 mg · tablet · SR")
  - `TierHeader` (①②③)
  - `HardStopBanner`
  - `Card`
  - `Footer` (link to About-AI)
- A `/#ui` page that shows all components (living style guide).
- **Desktop layout:** an `AppShell` wrapper. On screens wider than 600 px, patient screens sit in a centred, phone-width column (max ~480 px) on the light background, like WhatsApp Web. The radar (`#radar`) opts out and uses full width (see #27).
**Acceptance:**
- [ ] All components render at 360 px.
- [ ] Checked at 1366 px: patient screens stay in a centred column, nothing stretches edge to edge.
- [ ] `StockBadge` shows a different icon **and** word for each of the 3 states.
- [ ] No hard-coded UI text; all text comes from i18n (#4).

### #4 i18n strings + banned-word test
**Owner:** J · **Labels:** P0, ui, safety · **Depends on:** #1 · **Est:** 45 min · **Plan:** §4.4, CLAUDE.md §2
- `src/i18n/strings.ts`: `{ hi: {...}, en: {...} }` and a `t(key)` helper. Hindi is the default. Language is stored in `localStorage`.
- Include every fixed phrase from PLAN §4.4 (listed free, same composition, freshness labels, price unavailable, legal max, hard stop).
- Test **T21**: a Vitest test that scans `src/**/*.{ts,tsx}` and `strings.ts` for the banned list ("take this instead", "recommended", "best option", "equivalent", "safe to swap", "guaranteed", "100% available", "You will get it free"). It fails on any hit.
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
  - `lang`
- Actions: `setFacility`, `addRxLine`, `chooseCandidate`, `markGot(lineId, tier)`, `markNotGot(lineId)`, `reset`.
- No router; `App.tsx` switches on `step`. Hash routes only for `#radar`, `#counter`, `#about`, `#ui`.
**Acceptance:**
- [ ] A page refresh keeps the session.
- [ ] "New prescription" resets it.
- [ ] Unit test for `markNotGot` (status changes, nothing else).

### #34 Ask organisers + start the decisions log
**Owner:** M · **Labels:** P0, docs · **Depends on:** — · **Est:** 15 min · **Plan:** §15
- Ask the organisers:
  - Is pre-collected public data allowed? Pre-written docs? Any pre-written code?
  - What is the final deliverable (video length, slides, repo link)?
  - When are the judging rounds?
- Record the answers and the stack decision in `docs/DECISIONS.md` (date, decision, why).
**Acceptance:**
- [ ] `docs/DECISIONS.md` exists with the answers and D1 = stack choice.

---

## Phase 1 — Core logic + data (H1–H8)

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
- `confidenceOf(row, now)` with `now` injected.
- `haversineKm`, `mapsUrl`, `formatDistance` ("about 4 km" when accuracy > 1 km).
- Tests:
  - T10: 11.9 h → VERIFIED
  - T11: 12.1 h → ESTIMATED
  - T12: 72.1 h → UNKNOWN; a 1 h `patient_report` → ESTIMATED
  - null timestamp → UNKNOWN
  - Haversine distance KGMU↔Balrampur ≈ 2–3 km
**Acceptance:**
- [ ] Tests are green.
- [ ] No `Date.now()` inside `src/core` (grep check).

### #8 Data bundle builder v1 + loader
**Owner:** M · **Labels:** P0, data · **Depends on:** #1 · **Est:** 1.5 h · **Plan:** §5.5
- `scripts/data/build_bundle.py` (Python 3, stdlib only) reads `data/mvp/products.json.gz`, `compositions.json` and `safety.json`, then writes `public/data/products.min.json`, `compositions.min.json`, `safety.json` and `meta.json` (shapes in PLAN §5.5).
- Keep:
  - all JA products;
  - all brand products **with a key**;
  - brands without a key: name only (`k: null`), for type-ahead → Tier 0.
- `src/data/loadBundle.ts`: fetch all JSON once, map short fields → `Product` type, build lookup maps (`byId`, `byKey`), cache in memory.
- `npm run data:build` runs the Python script.
**Acceptance:**
- [ ] `public/data/` gzipped total ≤ 3 MB (print the sizes).
- [ ] The loader returns typed products in < 1.5 s on a mid phone (check with DevTools 4× CPU throttle).
- [ ] `meta.json` lists the sources with dates.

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
- [ ] Type-ahead stays < 50 ms over the full product list (benchmark in the test with `performance.now()`).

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
- `listedFree(key, level, freeLists)` and `counterSlip(product, level, ...)` → `{ askFor (generic text), jaProductName?, listed, match, sources }`.
- Handle `molecule_form` matches (label only; never used to suggest an alternative).
- Tests:
  - T19: brand → generic text shown
  - T20: DH-only key at PHC → not listed
  - DNS product → `askFor` = exact prescribed product, no alternative
**Acceptance:**
- [ ] Tests are green.
- [ ] Output strings come from i18n keys, not hard-coded.

### #12 Cascade `cascade.ts` + tests T7, T9, T16, T17, T18
**Owner:** M · **Labels:** P0, core, safety · **Depends on:** #6, #7, #11 · **Est:** 1.5 h · **Plan:** §6.5
- `buildMedicinePlan(rxLine, ctx)` → `PlanLine`, where ctx = facility, location, bundle, stock, now.
- Tier order is the constant `CASCADE`.
- Tier ② includes the facility's `lowCostOnCampus` (if any) before the nearest Kendras.
- Outlet ranking within a tier: confidence → in_stock → distance.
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
- Merge with the 212 JA Kendras (keep `error_radius_km` as `locationAccuracyKm`) and the 23 private pharmacies → `public/data/outlets.json`.
- Add a Hindi name for the government facilities.
**Acceptance:**
- [ ] Every outlet is inside the Lucknow bbox and has a source.
- [ ] Government facility levels are filled.
- [ ] `lowCostOnCampus` is null unless a source is given.

### #14 Simulated stock + radar seed
**Owner:** M · **Labels:** P0, data, demo · **Depends on:** #13, #30 · **Est:** 1 h · **Plan:** §5.4, §6.8
- `scripts/data/make_sim_stock.py` (fixed seed) → `public/data/stock.sim.json` for JA/private outlets near the demo facilities × demo keys plus ~200 random keys. Mix of `age_hours` (2, 30, 100, null) and sources (counter_tap, patient_report). Every row has `data_source: "simulated"`.
- `scripts/data/make_radar_seed.py` → `public/data/radar.seed.json` (~500 synthetic "not given" signals across government facilities, with a realistic skew: a few medicines short at a few facilities).
- `src/data/loadBundle.ts`: convert `age_hours` → `lastUpdatedAt = loadTime − age`.
**Acceptance:**
- [ ] The demo path shows all three freshness states and one patient_report.
- [ ] Both files carry `"_synthetic": true` metadata.

---

## Phase 1 — Screens (H1–H11, Jagriti; mocked data until #8/#12 land)

### #15 S1 Home + facility picker
**Owner:** J · **Labels:** P0, ui · **Depends on:** #3, #4, #5 · **Est:** 1.5 h · **Plan:** §4.3 S1
- Title, tagline, and two big buttons: "Take a photo of the prescription" and "Type the medicine name".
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
  - ① govt: "Listed as free (CHC level)" + SourceChip, or "Not on the free list for this level";
  - ② low-cost: JA product, ₹/unit, saving;
  - ③ private: "Legal maximum price" + date.
- `hardStop` → `HardStopBanner` only (no tiers ② ③ rendered at all).
- Disclaimer line: "National list — UP's list may differ".
- Button: "Counter slip" → S5.
**Acceptance:**
- [ ] Tier order never changes.
- [ ] Null price → "Price not available" (T17).
- [ ] No ✅ next to alternatives.
- [ ] Every number has a SourceChip.

### #18 S5 Counter slip + Got it / Not given
**Owner:** J · **Labels:** P0, ui · **Depends on:** #17, #19 · **Est:** 1.5 h · **Plan:** §4.3 S5
- Large-type list (20–24 px) titled "Ask for these medicines at the counter": generic name + strength + form + release, with the doctor-written brand in small text.
- Each row has two buttons: **Got it** and **Not given**. "Not given" calls `signals.record()` and marks the line.
- When all lines are answered:
  - any "Not given" → S6;
  - else → S7.
**Acceptance:**
- [ ] Readable at arm's length on a 360 px phone.
- [ ] State survives a refresh.
- [ ] Works offline.

### #19 Shortage signals `signals.ts` + test T22
**Owner:** M · **Labels:** P0, core · **Depends on:** #2 · **Est:** 45 min · **Plan:** §6.8
- `record({facilityId, key, now})` → appends to `localStorage['ds.signals']` with **only** facilityId, key, ts and source.
- `aggregate(seed, local, now, days=7)` → `[{facilityId, key, count, last}]`.
- Test T22: a signal holds exactly those fields; aggregate counts correctly; old signals drop out.
**Acceptance:**
- [ ] Tests are green.
- [ ] No location or user data is stored.

### #20 Re-plan with fewest stops `planner.ts` + test T24
**Owner:** M · **Labels:** P1, core · **Depends on:** #12, #14 · **Est:** 1.5 h · **Plan:** §6.6
- Greedy set cover over JA (then private for leftovers), max 3 stops, using non-UNKNOWN in_stock rows only.
- Leftovers → "Stock not known — ask at a nearby Kendra" + the nearest 3 Kendras.
- Test T24; plus a test that private is used only when JA can't cover a line.
**Acceptance:**
- [ ] Tests are green.
- [ ] Runs in < 50 ms for 10 lines × 250 outlets.

### #21 S6 Remaining plan (re-plan screen)
**Owner:** J · **Labels:** P0, ui · **Depends on:** #18, #20 (until #20: list the nearest Kendras per line) · **Est:** 2 h · **Plan:** §4.3 S6, §3
- Only the "Not given" lines, then stops in order ("In one trip"). For each stop show:
  - outlet name, distance (approximate if needed);
  - `StockBadge` per medicine;
  - ₹/unit;
  - "Open in Maps" (Google Maps link).
- On-campus HRF/JA card first if the facility has one.
- Private section last, under a ③ header.
- Complaint info card: "Free-list medicine not given? National health helpline 104".
- For each line: "Got it (Jan Aushadhi)", "Got it (private)", or "Not yet".
**Acceptance:**
- [ ] The word "Available" appears only on VERIFIED badges.
- [ ] Maps links open.
- [ ] The private section is never shown above JA.

### #22 S7 Trip summary
**Owner:** J · **Labels:** P1, ui · **Depends on:** #21 · **Est:** 45 min · **Plan:** §4.3 S7
- Counts: free / JA / private / not yet.
- "≈ ₹X saved" only from lines with both prices.
- A line saying the shortage signal was recorded (demo).
- "New prescription" button.
**Acceptance:**
- [ ] No saving is shown when prices are missing.
- [ ] Reset works.

---

## Phase 2 — AI, deploy, polish (H12–H18)

### #23 Gemini OCR proxy `functions/api/ocr.ts`
**Owner:** M · **Labels:** P1, ai, infra · **Depends on:** #1 · **Est:** 1.5 h · **Plan:** §7.3
- Cloudflare Pages Function.
- POST `{imageBase64}` → calls Gemini with the PLAN §7.3 prompt, `temperature: 0`, JSON response.
- Returns `{lines:[{text,strength,form}]}`.
- Upstream timeout 3.5 s; reject bodies > 2 MB; no logging of the image.
- Key and model from env (`GEMINI_API_KEY`, `GEMINI_MODEL`). Add `.dev.vars.example` (no real key).
**Acceptance:**
- [ ] Works locally with `wrangler pages dev` (cache/config inside the repo folder).
- [ ] Without a key it returns a 503 quickly.
- [ ] The key never appears in the client bundle (grep `dist/`).

### #24 S2 Photo capture + OCR wiring + fallback
**Owner:** M (screen file in `src/screens/` by agreement with J) · **Labels:** P1, ai, ui · **Depends on:** #16, #23 · **Est:** 1.5 h · **Plan:** §4.3 S2
- `<input type="file" accept="image/*" capture="environment">`.
- Compress on a canvas to ≤1600 px JPEG at quality 0.8.
- POST with a 4 s `AbortController` timeout.
- Each OCR line → `nameMatcher.top3` → S3 cards.
- Timeout, error or offline → S3 with type-ahead open and the message "Couldn't read the photo — type the name".
**Acceptance:**
- [ ] T14: garbage or a timeout never crashes.
- [ ] The photo is not stored anywhere (not in localStorage).
- [ ] The spinner text is in Hindi.

### #25 Deploy to Cloudflare Pages + offline PWA check
**Owner:** M · **Labels:** P0, infra · **Depends on:** #1 (redeploy after merges) · **Est:** 1 h · **Plan:** §7.4
- Connect the GitHub repo to Cloudflare Pages: build `npm run build`, output `dist`. Set `GEMINI_API_KEY` as a secret in the dashboard (never in the repo).
- Workbox precaches the shell, font and `public/data/*`.
- Test on a real Android phone:
  - install;
  - airplane mode;
  - cold start;
  - full type-ahead journey (T13).
- **Deploy early:** first deploy before **H12** (even a half-built app), so phone-only problems surface early.
- **Fast first screen:** the home screen renders before the medicine data finishes loading; the data loads in the background with a small "loading medicines…" state.
- **Fast search on cheap phones:** build the name search index once at load (or precompute it in `npm run data:build`), never per keystroke.
- **Update hygiene:** after each deploy, open the app on the demo phone and close/reopen it once so the new service worker takes over.
- Test once on an iPhone (Safari → Share → Add to Home Screen) if one is available; note any differences in the PR.
**Acceptance:**
- [ ] A public URL works on 4G.
- [ ] T13 passes on the phone.
- [ ] Lighthouse (Chrome DevTools, mobile preset) performance score ≥ 85; PWA installable.
- [ ] First load < 5 s with DevTools network throttling "Fast 4G".
- [ ] Type-ahead responds within 100 ms per keystroke with DevTools CPU throttling 4×.
- [ ] First deploy done before H12.
- [ ] iPhone result noted (or "no iPhone available").
- [ ] The URL is in the README.

### #26 S8 About AI & data sources (Responsible AI panel)
**Owner:** J · **Labels:** P0, ui, docs · **Depends on:** #3, #8 · **Est:** 1 h · **Plan:** §9
- Sections:
  - what AI does / never does (table);
  - the two human gates;
  - the data sources list from `meta.json` (name, date, link);
  - "demo_unverified" and "simulated stock" explained;
  - privacy (no login, photo not stored, signals anonymous);
  - limits.
- Linked from every footer and `#about`.
**Acceptance:**
- [ ] Readable in Hindi and English.
- [ ] Every source has a date.

### #27 S9 Department shortage radar (`#radar`)
**Owner:** J · **Labels:** P1, ui, demo · **Depends on:** #19, #14 · **Est:** 2 h · **Plan:** §4.3 S9, §6.8
- Top: "SYNTHETIC DEMO DATA" watermark (always visible).
- Top-10 shortages (facility × medicine, count over the last 7 days, last seen).
- Facility filter (by level).
- Simple bar list (no chart library needed; CSS bars are fine).
- A local signal tapped on **this device** appears here after a refresh. Signals are stored per device, so a phone tap does **not** reach a laptop radar; for the demo, use one device, or present the radar as synthetic.
- **Desktop layout:** full width on screens wider than 600 px (table + bars side by side); still usable at 360 px (stacked).
- **P2 stretch — cross-device sync:** `functions/api/signal.ts` (Cloudflare KV) stores anonymous `{facilityId, key, ts}` only; the radar polls it every 10 s, so a phone tap shows on the laptop live. Only after all P0/P1 work is done; never blocks the demo.
**Acceptance:**
- [ ] The watermark can't be hidden.
- [ ] Works offline.
- [ ] A new "Not given" raises its count.
- [ ] Checked at 1366 px (full-width layout) and 360 px (stacked).

### #28 Data validator `validate_bundle.py`
**Owner:** M · **Labels:** P1, data, safety · **Depends on:** #8, #10, #13, #14 · **Est:** 1 h · **Plan:** §5.6
- Implement all 8 rules of PLAN §5.6. Exit 1 on failure with a clear message.
- `npm run data:validate`; run it in the PR checklist.
**Acceptance:**
- [ ] Passes on the current bundle.
- [ ] A test fixture with a 0 price fails.

### #29 Parse the NHSRC facility-wise EDL into free lists
**Owner:** M · **Labels:** P1, data · **Depends on:** #10 · **Est:** 2 h · **Plan:** §5.2
- Parse `data/raw/nhsrc_facility_wise_edl.pdf` (46 pages; SC/PHC/CHC/DH sections) with pdfplumber/pypdf, installed into `.pylibs/`.
- Add rows to `free_lists.json` with `source: "NHSRC_EDL"`. Unmatched rows go to a CSV.
- **Cut this if H15 passes without it**; NLEM levels are enough for the demo.
**Acceptance:**
- [ ] Coverage report shows the added keys per level.
- [ ] No regression in #10 tests.

---

## Phase 3 — Demo, video, deck (H15–H24)

### #30 Demo prescription + demo data check
**Owner:** M + J · **Labels:** P0, demo · **Depends on:** #8 · **Est:** 45 min (do early, H2–H3) · **Plan:** §12.2
- Choose 5 lines (metformin 500 SR brand, amlodipine 5 brand, pantoprazole 40 brand, atorvastatin 10 brand, levothyroxine brand) whose keys exist with a JA product and NLEM listing (except levothyroxine = hard stop).
- Write them on a synthetic prescription (paper, our own handwriting) and photograph it.
- Save the photo in `docs/demo/` (synthetic only).
- List the exact product ids and keys in `docs/DEMO_SCRIPT.md`.
**Acceptance:**
- [ ] Each line resolves through type-ahead.
- [ ] Each shows the expected tier ① status.
- [ ] Levothyroxine shows the hard stop.

### #31 Video (3–5 min) + demo script
**Owner:** J (M records the screen) · **Labels:** P0, demo · **Depends on:** #25, #30 · **Est:** 2 h · **Plan:** §12.3
- Follow PLAN §12.3. Record the phone screen (Android screen record) plus voice-over in Hindi/English.
- Show:
  - airplane mode;
  - hard stop;
  - SR≠IR;
  - Not given → re-plan;
  - radar with the watermark;
  - About-AI.
- Export 1080p MP4 and keep a backup copy on both laptops.
**Acceptance:**
- [ ] ≤ 5 min.
- [ ] Every number on screen is from PLAN §1.
- [ ] Synthetic labels are visible.

### #32 Pitch deck fixes
**Owner:** J · **Labels:** P0, docs, demo · **Depends on:** — · **Est:** 1 h · **Plan:** §14.1, §1
- Apply all fixes in PLAN §14.1.
- Restructure the story as government-free first.
- Add an architecture slide (PLAN §7), a Responsible AI slide (§9) and a scale-path slide (§14).
**Acceptance:**
- [ ] No unverified number remains.
- [ ] Manoj has reviewed it.

### #33 S10 Counter mode (`#counter`) — stretch
**Owner:** J · **Labels:** P2, ui, demo · **Depends on:** #14, #21 · **Est:** 1.5 h · **Plan:** §4.3 S10
- Pick an outlet → list the demo medicines → tap "In stock" or "Out". Each tap writes a local stock row (`verificationSource: 'counter_tap'`, `dataSource: 'counter_mode'`, `lastUpdatedAt: now`) that overrides simulated rows for that outlet + key.
- The patient view then shows VERIFIED "Updated just now".
**Acceptance:**
- [ ] Labelled "demo counter mode".
- [ ] The update appears on S6 instantly.

### #35 Bug bash + manual test checklist (T13–T17)
**Owner:** M + J · **Labels:** P0, demo · **Depends on:** feature freeze (H18) · **Est:** 1.5 h
- Run on two real phones:
  - T13 airplane cold boot;
  - T14 OCR garbage;
  - T15 location denied;
  - T16 unknown medicine;
  - T17 null price;
  - 360 px layout;
  - Hindi rendering;
  - the banned-word test.
- File each bug as a new issue labelled `bug`; fix only P0 bugs after code freeze (H21).
**Acceptance:**
- [ ] Checklist results are pasted into the issue.
- [ ] Zero open P0 bugs at H21.

---

## General definition of done (every issue)
- [ ] Branch `feat/<#>-name` (or `fix/`, `data/`, `docs/`); PR to `main` with `Closes #<n>`.
- [ ] `npm run test` and `npm run build` are green; `npm run data:validate` is green if data changed.
- [ ] No rule in `CLAUDE.md` §2–§3 is broken (wording, tier order, freshness, null prices, demo labels).
- [ ] UI checked at 360 px, in Hindi, with the network off (if it is on the demo path).
- [ ] Commit author is the human; no AI co-author trailer; no "Generated with" line in the PR.
- [ ] The other teammate has reviewed it; squash-merge.

## Summary by owner
| Manoj | Jagriti |
|---|---|
| #1 bootstrap · #2 types · #34 organisers | #3 UI primitives · #4 i18n + T21 · #5 store |
| #6 key · #7 freshness/geo · #8 bundle · #9 matcher | #15 S1 · #16 S3 · #17 S4 |
| #10 free lists · #11 govtFree · #12 cascade | #18 S5 · #21 S6 · #22 S7 |
| #13 outlets · #14 sim stock · #19 signals · #20 planner | #26 About-AI · #27 radar |
| #23 Gemini proxy · #24 S2 OCR · #25 deploy | #31 video · #32 deck · #33 counter mode (stretch) |
| #28 validator · #29 NHSRC parse | #30 demo data + #35 bug bash (both) |
