# Dawa Setu — End-to-End Build Plan (AI Kaushal Hackathon 2026, Finals 8–9 Dec, IIIT Lucknow)

> Read `CLAUDE.md` first (rules). This file is the **what** and **how**. `docs/ISSUES.md` is the **who** and **when**.
> `docs/RESEARCH_GOVT_FREE_MEDICINE.md` holds the cited research behind §2–§3.
> Team: **Manoj** (core logic, data, AI proxy, PWA, deploy) · **Jagriti** (UI, screens, Hindi copy, radar, About-AI, video).

---

## 0. TL;DR

- **Problem:** UP gives OPD medicines **free** at government facilities, but patients often leave the counter
  without some of them. They then buy **branded medicine at full price** from the private shop outside,
  because they don't know (a) which generic to ask for, (b) that a cheaper government generic (Jan Aushadhi)
  exists nearby, or (c) where to go next. The department doesn't know which medicines ran out where,
  because counter stock is not digital.
- **Product:** a Hindi-first, offline-capable phone web app. Photo of the prescription → patient confirms
  each medicine → for each one, a fixed order: **free government list → Jan Aushadhi → private (last)**
  → a **counter slip** to show at the free dispensary → **Got it / Not given** taps → re-plan only the missing
  medicines → each "Not given" becomes an anonymous **shortage signal** on a department radar.
- **AI:** Gemini reads the handwritten or printed prescription (with a mandatory human tap to confirm), and
  writes plain-Hindi explanations. All medical-safety logic (exact composition match, do-not-substitute,
  freshness) is **deterministic code with tests**. AI never decides a substitution.
- **Demo goal:** a 3–5 min video plus a live phone demo showing one real-looking prescription going from
  photo to a one-trip plan in under 60 seconds, including **one hard stop**, **one SR≠IR catch**, **one
  "Not given" re-plan**, and **airplane mode**.

---

## 1. Problem and evidence (use only these corrected figures in the deck/video)

All verified in `docs/RESEARCH_GOVT_FREE_MEDICINE.md`. **Do not quote anything that is not in this table.**

| Claim | Source |
|---|---|
| **60% of OPD patients** surveyed at two medical colleges did not get all prescribed medicines | CAG Report **No. 8 of 2024** (UP) |
| UPMSCL supplied only **60%** of DGMH demand, **53%** of NHM demand, **2%** of medical-education demand | CAG 8/2024 |
| Stock-outs up to **1,459 days** (CHCs), 1,433 days (women's hospitals) | CAG 8/2024 |
| In **Lucknow's 6 PHCs, 7–10 of 20** sampled drugs were never available | CAG 8/2024 |
| **What the patient receives at the counter is not recorded in DVDMS** — given out offline | CAG 8/2024 §4.13.6 |
| Prescribed-versus-given **cannot be checked** (the slip leaves with the patient) | CAG **No. 2 of 2019** §7.3 |
| UP has **no grievance mechanism for free drugs** | CAG 2/2019 §7.4 |
| UP EDL cut to **295** drugs in Oct 2020 (medical colleges: 839); the list is not public | CAG 8/2024 §4.4 |
| National EML by level: SHC 113 · PHC 179 · CHC 301 · SDH 318 · DH 381 | PIB, 31 Jul 2026 |
| FDSI (2015): EDL must be **displayed**, free drugs publicised as an **entitlement**, grievance via **104** | FDSI Operational Guidelines |
| UP (2022/2023): doctors told to prescribe by salt name and only what the hospital stocks; hospitals told to display available-medicine lists | Deputy CM directives (news) |
| Lucknow sting (Jun 2025): free drugs "declared unavailable", patients sent outside | India Today via MedBound Times |
| KGMU has **22 HRF counters**, up to 70% below market | Amar Ujala, 7 Dec 2025 |
| No Indian state has a **live public facility-level stock view**; AP only *plans* one (2026) | research §5 |
| ~286 Jan Aushadhi Kendras in Lucknow (we geocoded 212 functional) | PMBI Kendra locator |

**Do not quote** these (not re-verified): "45% IPD", "13.77% of orders fully supplied", "UPMSCL public stock dashboard",
"60% of out-of-pocket spending is medicines". The deck's "2017 CAG" → **CAG 2/2019 and 8/2024**; NSQ "287" → check
the latest CDSCO alert before quoting any number.

**One-sentence problem statement for the deck:**
*"UP already pays for free medicine, but when the counter runs out, the patient walks to the nearest private
shop and pays the brand price — and nobody in the system learns that the counter ran out."*

---

## 2. How the government free-medicine system works today (outpatient, UP)

Summary (details + citations in `docs/RESEARCH_GOVT_FREE_MEDICINE.md`):

1. **Registration (OPD slip)** at the OPD counter, or ABHA "Scan & Share" QR → token → OPD card printed.
   KGMU uses ors.gov.in.
2. **Doctor consultation** → prescription on the OPD slip, often by **brand name**, despite UP directives
   (2022/2023) to prescribe by salt name and only what the hospital stocks.
3. **Drug Distribution Counter (DDC)** hands out what is on the facility list **and** in stock that day.
   **What is given is not recorded in DVDMS** — it is handed out offline, and the slip leaves with the patient.
4. **Supply chain:** UPMSCL buys centrally → district drug warehouses → facilities **indent** through DVDMS.
   DVDMS tracks warehouse/store stock, not counter dispensing; UPMSCL couldn't even produce state-level
   indent-versus-supply data for the CAG. Hospitals may buy locally (up to 20% of the drug budget).
5. **If an item is not given:** the patient is told to "buy from the market" → usually the private chemist at the
   gate, brand at full MRP. Low-cost government options exist but are not pointed to: **HRF counters** (KGMU:
   22 counters, up to 70% cheaper), **Jan Aushadhi Kendras** (on campus at some hospitals; 286 in Lucknow).
6. **Grievance:** UP has **no grievance mechanism for free drugs** (CAG 2019). National FDSI guidelines ask for a
   **104** helpline + SMS/web. We show only verified channels, as information.

### Where it breaks (the gaps we target)

| # | Gap | Who suffers |
|---|---|---|
| G1 | Prescription has a **brand name**; the counter list is in **generic names** → patient can't ask for or check the right medicine | patient |
| G2 | Patient doesn't know **which medicines should be free** at this level of facility, so doesn't ask | patient |
| G3 | When the counter is out, nothing tells the patient the **next cheapest government option** (Jan Aushadhi) or its exact generic | patient |
| G4 | **Multiple trips** — patient visits several shops for a 4-medicine prescription | patient, attendant |
| G5 | "Not given" events are **invisible**: dispensing is offline, prescribed-vs-given can't be checked, so the department sees indents, not unmet demand at the counter | department |
| G5b | No grievance loop for free drugs; false "not available" claims go unchallenged | patient, department |
| G6 | Brand→generic confusion is **unsafe** if done by name only (SR vs IR, succinate vs tartrate, strengths) | patient safety |
| G7 | Patients and attendants are often **low-literacy, Hindi-speaking, on cheap phones with poor network** | everyone |

---

## 3. How Dawa Setu fills each gap

| Gap | Feature | Screen |
|---|---|---|
| G1 | **Counter slip**: for each brand on the prescription, show the **generic name + strength + form + release type** in big Hindi/English text, to show at the DDC | S5 |
| G2 | **"Listed as free"** badge per medicine for the chosen facility level (from NLEM 2022 levels + NHSRC facility EDL + AAM EML); wording is always "listed", never "you will get it" | S4 |
| G3 | After **Not given**: same-composition **Jan Aushadhi** product, price per unit, saving vs the brand, nearest Kendras with distance, stock freshness | S6 |
| G4 | **One-trip plan**: groups all missing medicines by the fewest stops (Kendra that has most of them first) | S6, S7 |
| G5 | Every **Not given** creates an anonymous **shortage signal** `{facility, composition_key, time}` → **department radar** (synthetic in the demo). This is the first **prescribed-vs-given record** the system has ever had | S9 |
| G5b | "Listed as free" lets the patient ask by generic name; a "Medicine not given — complaint" info card shows the verified channel (104) — no auto-filing | S6 |
| G6 | **Exact composition key** + **do-not-substitute hard stop** + **two human gates**, all tested | core |
| G7 | Hindi first, large text, ≥48 px buttons, works **offline** after first load, ~2 MB data | all |

**Tier ② is "government low-cost", not just Jan Aushadhi:** when the facility has an on-campus HRF counter or
Jan Aushadhi Kendra (data field `low_cost_on_campus`, filled only from a verified source — KGMU HRF is verified),
show it first inside tier ②, then the nearest Kendras. This keeps the patient inside the public system.

**Grievance (only verified info):** on S6, a small "Complaint" card: "Free-list medicine not given? National health
helpline 104" — text only, no auto-filing, no promises. Add a UP-specific channel only after verifying it.

**Why this is new (for the pitch):** no state has a live public facility stock view (AP only plans one), and UP has
no record of prescribed-vs-given. Dawa Setu creates that record **from the patient's side**, with zero hospital
software change.

**What we deliberately do NOT do:** no ordering or delivery, no payment, no login, no claim of live hospital
stock, no inter-hospital transfer promise, no dosage advice, no private pharmacy before government options.

---

## 4. Product

### 4.1 Users
- **Primary:** patient or attendant at a UP government OPD in Lucknow, Hindi-speaking, Android phone.
- **Secondary (demo only):** a Kendra/dispensary pharmacist making a one-tap stock update (counter mode).
- **Tertiary (demo only):** a district health officer looking at the shortage radar.

### 4.2 Main journey (the demo path)

```
S1 Home ──► S2 Photo/OCR ──► S3 Confirm medicines (human gate 1) ──► S4 Medicine plan
                    │                                                  │
                    └── offline / OCR fails ──► S3 type-ahead          ▼
                                                     S5 Counter slip (show at DDC) — Got it / Not given
                                                                       │ (any Not given)
                                                                       ▼
                                          S6 Remaining plan: Jan Aushadhi → private (last) + complaint link
                                                                       ▼
                                                     S7 Trip summary (free / bought / saved)
Side screens: S8 About-AI & data sources · S9 Department radar (#radar) · S10 Counter mode (#counter, stretch)
```

### 4.3 Screens (owner: Jagriti; logic from `src/core` by Manoj)

| ID | Screen | Content | Must-haves |
|---|---|---|---|
| S1 | **Home** | App name + tagline; "Take a photo of the prescription" (primary), "Type the medicine name" (secondary); **"Which hospital are you at?"** facility picker (nearest govt facilities if location allowed, else searchable list); language toggle (Hindi/English) | Demo-data ribbon; works offline |
| S2 | **Photo / OCR** | Camera or gallery input → compress to ≤1600 px JPEG → send to `/api/ocr` → progress "Reading the prescription…" | 4 s timeout → fallback to S3 type-ahead with message "Couldn't read the photo — type the name" |
| S3 | **Confirm medicines** | One card per prescription line: OCR text as read + **top-3 candidate chips** (none pre-selected) + "None of these → type the name" type-ahead; add/remove line | **Human gate 1**; score <0.45 → no chips, type-ahead only; Tier-0 (name-only) items marked "Composition not known — show this to the pharmacist" |
| S4 | **Medicine plan** | Per medicine card: `CompositionLine` (salt + strength + form + release); **govt tier** badge ("Listed as free · CHC level" with source chip) or "Not on the free list"; JA price/unit + saving; private = legal max price; hard-stop banner when DNS | Fixed tier order; no ✅ on alternatives; `SourceChip` on every number |
| S5 | **Counter slip** | Big-type list "Ask for these medicines at the counter": generic name, strength, form, release, (brand written by doctor in small text). Each row: **Got it** / **Not given** buttons. "Show this screen at the counter" | Text ≥20 px; readable by pharmacist upside-down? no — just large; works offline |
| S6 | **Remaining plan** (re-plan) | Only the not-got medicines: (1) other govt option only if real data, (2) **Jan Aushadhi**: same-key product, ₹/unit, nearest 3 Kendras (distance, `StockBadge` with freshness, Maps link), (3) **private last**: ceiling price + nearest pharmacies; grouped as "In one trip" (stops ordered to cover most medicines first); complaint link | Never "available" unless VERIFIED; null price → "Price not available" |
| S7 | **Trip summary** | Got free: N · Bought at JA: N (₹x) · Private: N · **Saved ≈ ₹y vs brand MRP** (only where both prices exist) · "Shared anonymously with the department (demo)" | Saving shown only from real prices, else omitted |
| S8 | **About AI & data** | What AI does / doesn't do; the two human gates; data sources with dates; "demo_unverified" disclosure; privacy (no login, photo not stored); limits | Linked from every screen footer |
| S9 | **Department radar** (`#radar`) | Table/heat grid: facility × medicine, count of "Not given" in last 7 days, trend; top 10 shortages; filter by facility level | Permanent **"SYNTHETIC DEMO DATA"** watermark; merges seed + this device's signals |
| S10 | **Counter mode** (`#counter`, stretch) | Pharmacist picks outlet → list of medicines → one tap "In stock / Out" → writes a stock row with `now`, source `counter_tap` → patient view shows VERIFIED | Labelled demo; local only |

### 4.4 Copy rules (summary — full list in `CLAUDE.md` §2)
- Govt: "Listed as free (CHC level)" — never "You will get it free".
- Alternative: "Same composition — show this to the pharmacist".
- Stock: VERIFIED "Available · 2 h ago, from the counter" · ESTIMATED "Possibly available · 30 h ago" · UNKNOWN "Stock not known".
- Price null: "Price not available". NPPA: "Legal maximum price (NPPA, <date>)".
- Hard stop: "Do not change this medicine without your doctor's advice" — no alternatives rendered at all.

---

## 5. Data

### 5.1 Inputs (already collected; see `data/INGESTION_LOG.md`)
Copied into this repo under `data/` (small files only; the 36 MB `products.json` is stored as `products.json.gz`, ~2 MB):

| File | What | Used for |
|---|---|---|
| `data/mvp/products.json.gz` | 37,987 products (283 JA + 37,704 brands), composition keys, prices, `demo_unverified` | names, keys, prices |
| `data/mvp/compositions.json` | 883 keys → product ids, `has_jan_aushadhi`, `has_nlem`, cheapest | alternatives |
| `data/mvp/safety.json` | 8 do-not-substitute salts | hard stop |
| `data/salts.json` | 58 curated salts (draft) | salt ids |
| `data/clean/nlem2022_split.csv` | NLEM 2022 rows with **levels P/S/T**, components, form, release | free list per level |
| `data/clean/aam_phc_eml.csv` | AAM-PHC/UPHC EML (179, names only) | PHC free list |
| `data/raw/nhsrc_facility_wise_edl.pdf` | NHSRC facility-wise EDL (SC/PHC/CHC/DH) | free list per level (to parse) |
| `data/clean/ja_kendras_lucknow_geo.csv` | 212 Kendras with lat/lng + `error_radius_km` | JA outlets |
| `data/clean/hospitals_lucknow_osm.csv` | 328 hospitals (ownership unknown) | govt facility list (curate) |
| `data/clean/pharmacies_lucknow_osm.csv` | 23 pharmacies | private outlets |
| `data/clean/nppa_ceiling*.csv`, `nppa_compendium_2022.csv` | NPPA ceiling prices (dated) | private upper bound |
| `data/scripts/*.py` | the scripts that built all of the above | reproducibility |

`tier0_names.csv` (254k brand names, 36 MB) stays **out** of the repo; type-ahead uses the 37,987 product names.

### 5.2 Facility levels and the free list (the core government feature)

```
FacilityLevel = 'SC' | 'PHC' | 'CHC' | 'DH' | 'MC'     (Sub-centre, AAM-PHC/UPHC, CHC, District Hospital, Medical College)
NLEM level P → PHC, CHC, DH, MC     S → CHC, DH, MC     T → MC
NHSRC facility EDL section → that level (and above, if the doc says so — check while parsing)
AAM-PHC EML → PHC
```
- Output `free_lists.json`: `composition_key → [{ level, source, source_ref }]`.
- A key is "listed at level L" if **any** source lists that **exact key** at L.
- If a source row has **no strength** (e.g. "Halothane: liquid"), match on `salt_id + dosage_form + release_type`
  and mark `match: "molecule_form"` → UI says "This medicine (in this form) is listed as free — ask about the strength at the counter".
  Never use that row to **suggest an alternative**; it only labels the prescribed medicine.
- Header disclaimer everywhere: *"National list (NLEM/NHSRC) — UP's own list may differ"*
  (national list as proxy; UP's own EDL is not public).

### 5.3 Outlets
- **Govt facilities** (`outlets.govt.json`): curate **15–25** Lucknow government facilities from the OSM list +
  public knowledge (KGMU, Balrampur Hospital, Civil Hospital/SPM, RML Institute, Lok Bandhu, Ram Sagar Mishra,
  Bhaurao Deoras, Rani Laxmi Bai, several CHCs/UPHCs). Fields: `id, name, name_hi, level, lat, lng, osm_id,
  ownership: "govt", ownership_source: "name + public listing", low_cost_on_campus: [{ kind: 'hrf'|'ja', note,
  source_url }] | null` (fill only from a verified source; KGMU → HRF counters, Amar Ujala 7 Dec 2025).
- **Jan Aushadhi Kendras** (`outlets.ja.json`): all 212 with `location_accuracy_km` (show "~4 km accuracy"
  when pincode-level; show distance as "about").
- **Private** (`outlets.private.json`): the 23 OSM pharmacies (+ optional few added manually), shown last.

### 5.4 Simulated stock (honest demo data)
- `stock.sim.json` rows: `{ outlet_id, composition_key, status: 'in_stock'|'out_of_stock', age_hours: number|null,
  verification_source: 'counter_tap'|'patient_report', data_source: 'simulated' }`.
- At load time, `lastUpdatedAt = appLoadTime − age_hours` (so the three freshness states look right whenever
  the demo runs). `age_hours: null` → `lastUpdatedAt: null` → UNKNOWN.
- Must include for the demo medicines: one VERIFIED (≤12 h), one ESTIMATED (12–72 h), one UNKNOWN, one
  patient_report (never VERIFIED), one `out_of_stock`.
- Generated by `scripts/data/make_sim_stock.py` with a fixed random seed.

### 5.5 The app bundle (`public/data/`, generated by `npm run data:build`, budget ≤ 3 MB gzipped total)

| File | Shape |
|---|---|
| `meta.json` | `{ builtAt, schemaVersion, sources: [{id, name, url, date}], counts }` |
| `products.min.json` | array of `{ id, n (name), a (aliases), t ('ja'|'brand'), k (key|null), c ([saltId,strength,unit]…), f, r, mrp, ppu, ps (price source id), pd (price date), dns }` |
| `compositions.min.json` | `key → { ids, ja (JA product id|null), cheapestPpu }` |
| `free_lists.json` | §5.2 |
| `nppa.json` | `key → { ceilingPpu, date, sourceRef }` |
| `outlets.json` | govt + ja + private with `kind` |
| `stock.sim.json` | §5.4 |
| `safety.json` | DNS salts + reasons |
| `radar.seed.json` | synthetic signals: `{ facility_id, key, ts_offset_h }[]` (~500 rows) |

### 5.6 Validator (`npm run data:validate`, runs in CI/pre-PR; any failure = red build)
1. For every product with `k`: rebuilding the key from `c, f, r` gives the same `k`; components sorted; `r` non-empty.
2. Any `k` containing a DNS salt → `dns: true`.
3. No product, outlet or stock row claims `verified`; every stock row has `data_source`.
4. No price is `0` (null is allowed); every non-null price has a source id and date.
5. Every `free_lists` key exists in `compositions` **or** is marked `match: "molecule_form"`.
6. Every outlet has lat/lng inside the Lucknow bounding box (26.6–27.1 N, 80.7–81.2 E) and a source.
7. Demo medicines (§12.2) all resolve to a key and have JA + stock rows.
8. Total gzipped size of `public/data/` ≤ 3 MB.

---

## 6. Algorithms (`src/core`, pure TS, all tested)

### 6.1 Composition key — `compositionKey.ts`
```ts
export function buildKey(p: { components: Comp[]; dosageForm: string|null; releaseType: string|null }): CompositionKey|null {
  if (!p.dosageForm || !p.releaseType || !p.components?.length) return null;
  const parts = p.components.map(c =>
    c.saltId && c.strengthValue != null && c.strengthUnit
      ? `${c.saltId}:${trimScale(c.strengthValue)}:${c.strengthUnit}` : null);
  if (parts.some(x => x === null)) return null;
  return `${(parts as string[]).sort().join('+')}|${p.dosageForm}|${p.releaseType}` as CompositionKey;
}
// trimScale: 5.0 -> "5", 0.50 -> "0.5"  (must match the Python builder exactly)
export const sameComposition = (a: CompositionKey|null, b: CompositionKey|null) => !!a && !!b && a === b;
```

### 6.2 Name matcher — `nameMatcher.ts`
1. `normalize`: lowercase, strip pack words (`tab`, `tablet`, `cap`, `strip`, `10's`), unify `mg`, collapse spaces.
2. Candidates via **trigram index** over names + aliases (build index once at load, ~38k names).
3. Score with **weighted Levenshtein** — OCR confusion pairs cost 0.3: `l/1, 0/o, 5/s, 8/b, rn/m, cl/d, ii/u`;
   strength tokens must agree (if the line has "500", candidates with a different number drop 0.3).
4. Return **top 3** with score ≥ **0.45**; below → `[]` → UI shows type-ahead only.
5. Never auto-select. Return also `tier` (1 if key, else 0).

### 6.3 Government free lookup — `govtFree.ts`
```ts
listedFree(key, level, freeLists) -> { listed: boolean, match: 'exact'|'molecule_form'|null, sources: SourceRef[] }
counterSlip(product, freeLists, level) -> { askFor: { genericName, strength, form, release }, listed, ... }
```
- For a **brand**, `askFor` = the generic description built from components (salt name + strength + form +
  release), and the JA product name if one exists with the same key.
- For a DNS medicine: `askFor` = the exact prescribed medicine; no alternative text.

### 6.4 Freshness — `freshness.ts`
```ts
export function confidenceOf(r: { lastUpdatedAt: string|null; verificationSource: string }, now: Date): Confidence {
  if (!r.lastUpdatedAt) return 'UNKNOWN';
  const h = (+now - +new Date(r.lastUpdatedAt)) / 3_600_000;
  if (r.verificationSource === 'patient_report') return h <= 72 ? 'ESTIMATED' : 'UNKNOWN';
  if (h <= 12) return 'VERIFIED';
  if (h <= 72) return 'ESTIMATED';
  return 'UNKNOWN';
}
```

### 6.5 Cascade — `cascade.ts`
```ts
export const CASCADE = ['govt_free', 'jan_aushadhi', 'private'] as const;   // order is a constant, never sorted
buildMedicinePlan(line, ctx) -> PlanLine {
  hardStop: dns,                                  // if true: no alternatives in any tier
  govt:   { listed, match, sources, askFor },     // §6.3
  ja:     hardStop ? null : { product (same key), ppu, savingVsPrescribed, outlets: rankOutlets('ja') },
  private:hardStop ? null : { ceiling (nppa), outlets: rankOutlets('private') },
}
```
- Saving = `(prescribed.ppu − ja.ppu) × qty` only if both non-null; else omitted.
- Within a tier, outlets are ranked by: freshness (VERIFIED > ESTIMATED > UNKNOWN) → in_stock → distance.

### 6.6 Planner (re-plan, fewest stops) — `planner.ts`
- Input: missing lines (after Not given), user location, outlets with stock.
- Greedy set cover: pick the outlet (JA first, private only for lines JA can't cover) that covers the most
  missing lines with non-UNKNOWN in_stock, tie-break by distance; repeat. Max 3 stops; leftover lines show
  "Stock not known — ask at a nearby Kendra" with the nearest Kendras.
- Output: ordered stops `{ outlet, lines[], distanceKm, mapsUrl }`.

### 6.7 Geo — `geo.ts`
- Haversine km; `mapsUrl(lat,lng) = https://www.google.com/maps/dir/?api=1&destination=${lat},${lng}`.
- If outlet `locationAccuracyKm > 1` → show "about X km".
- Location denied → facility picker / pincode picker; distances computed from the chosen facility.

### 6.8 Shortage signals — `signals.ts`
- On Not given at the govt tier: push `{ facilityId, key, ts, source: 'patient_tap' }` to `localStorage['ds.signals']`.
- Radar = `radar.seed.json` (synthetic) + local signals; aggregate by facility × key, last 7 days.
- Stretch: POST to `/api/signal` (Cloudflare KV) — only anonymous fields, no location finer than facility.

---

## 7. Architecture

```
┌──────────── Phone browser (PWA, offline after first load) ─────────────┐
│ React screens (src/screens) ── Zustand store (src/store, localStorage)  │
│        │                                                               │
│        ▼                                                               │
│ src/core (pure TS): nameMatcher · compositionKey · govtFree · cascade · │
│                     freshness · planner · geo · signals                │
│        ▲                                                               │
│ src/data loader ◄── public/data/*.json (precached by Workbox)           │
└────────┬───────────────────────────────────────────────────────────────┘
         │ only when online, 4 s timeout
         ▼
 /api/ocr  (Cloudflare Pages Function, holds GEMINI_API_KEY)  ──► Gemini (vision → JSON lines)
 /api/explain (optional: plain-Hindi explanation of a composition; cached; never decides anything)
```

### 7.1 Folder layout
```
Dawa-Setu/
  CLAUDE.md  README.md  .gitignore  .npmrc  .githooks/commit-msg
  docs/        PLAN.md ISSUES.md RESEARCH_GOVT_FREE_MEDICINE.md DECISIONS.md DEMO_SCRIPT.md
  data/        inputs (see §5.1) + scripts/ (original Python)
  scripts/data/ build_bundle.py  parse_nhsrc_edl.py  build_free_lists.py  make_sim_stock.py
               make_radar_seed.py  curate_govt_facilities.py  validate_bundle.py
  public/      data/ (generated)  fonts/NotoSansDevanagari-*.woff2  icons/  manifest
  functions/api/ocr.ts  functions/api/explain.ts
  src/
    core/      types.ts compositionKey.ts nameMatcher.ts govtFree.ts freshness.ts cascade.ts
               planner.ts geo.ts signals.ts   + *.test.ts
    data/      loadBundle.ts  (fetch + parse + build indexes once)
    store/     session.ts  (step machine: home→capture→confirm→plan→slip→replan→summary)
    ui/        SourceChip StockBadge CompositionLine TierHeader HardStopBanner DemoRibbon BigButton …
    screens/   S1Home … S10Counter, About, Radar
    i18n/      strings.ts
    App.tsx main.tsx index.css
```

### 7.2 Type contract (`src/core/types.ts` — change only in its own PR)
```ts
export type CompositionKey = string & { __brand: 'CompositionKey' };
export type FacilityLevel = 'SC' | 'PHC' | 'CHC' | 'DH' | 'MC';
export type Confidence = 'VERIFIED' | 'ESTIMATED' | 'UNKNOWN';
export type Tier = 'govt_free' | 'jan_aushadhi' | 'private';

export interface Comp { saltId: string; saltName: string; strengthValue: number|null; strengthUnit: string|null }
export interface Product {
  id: string; name: string; aliases: string[]; kind: 'ja' | 'brand';
  key: CompositionKey|null; components: Comp[]; dosageForm: string|null; releaseType: string|null;
  mrp: number|null; ppu: number|null; priceSource: string|null; priceDate: string|null;
  dns: boolean; dataStatus: 'demo_unverified';
}
export interface SourceRef { id: string; label: string; date: string|null; url?: string }
export interface Outlet {
  id: string; name: string; nameHi?: string; kind: 'govt' | 'ja' | 'private'; level?: FacilityLevel;
  lat: number; lng: number; locationAccuracyKm: number; address?: string; source: SourceRef;
  lowCostOnCampus?: { kind: 'hrf' | 'ja'; note: string; source: SourceRef }[] | null;   // govt facilities only
}
export interface StockRow {
  outletId: string; key: CompositionKey; status: 'in_stock' | 'out_of_stock';
  lastUpdatedAt: string|null; verificationSource: 'counter_tap' | 'patient_report';
  dataSource: 'simulated' | 'counter_mode';
}
export interface RxLine { id: string; rawText: string; candidates: Product[]; chosen: Product|null }
export interface PlanLine {
  rxLineId: string; product: Product; hardStop: boolean;
  govt: { listed: boolean; match: 'exact'|'molecule_form'|null; sources: SourceRef[]; askFor: string };
  ja: { product: Product; ppu: number|null; saving: number|null; outlets: RankedOutlet[] } | null;
  private: { ceilingPpu: number|null; ceilingSource: SourceRef|null; outlets: RankedOutlet[] } | null;
  status: 'pending' | 'got_govt' | 'got_ja' | 'got_private' | 'not_got';
}
export interface RankedOutlet { outlet: Outlet; distanceKm: number|null; stock: StockRow|null; confidence: Confidence }
```

### 7.3 Gemini proxy (`functions/api/ocr.ts`)
- Input: `{ imageBase64 (≤1600 px JPEG) }`. Output: `{ lines: [{ text, strength?, form?, confidence }] }`.
- Prompt (system): *"You read Indian medical prescriptions. Return JSON only: {lines:[{text,strength,form}]}.
  Copy each medicine line exactly as written. Do not guess. If a line is illegible return text '?'. Do not add
  dosage advice."* `temperature: 0`, `responseMimeType: application/json`.
- Model name from env `GEMINI_MODEL` (a current Flash model). Key from env `GEMINI_API_KEY` (Pages secret).
- Server: 3.5 s upstream timeout; reject images > 2 MB; no logging of image bodies.
- Client: 4 s timeout → on fail, go to type-ahead. The app is fully usable without the proxy.
- **Never** send real patient prescriptions during the hackathon; use the synthetic demo slips (§12.2).

### 7.4 Offline / PWA
- `vite-plugin-pwa` with `registerType: 'autoUpdate'`, precache app shell + font + `public/data/*.json`.
- Test: load once → DevTools Offline → hard reload → full journey works except photo OCR (falls back).

---

## 8. Design system

| Token | Value | Use |
|---|---|---|
| navy | `#0F2A43` | headers, primary text |
| teal | `#0E8C7F` | primary buttons, govt-free badge |
| amber | `#E0A100` | ESTIMATED, warnings |
| red | `#C0392B` | hard stop, out of stock |
| light | `#EEF4F7` | background |
| grey | `#5B6B78` | UNKNOWN, secondary text |

- Font: Noto Sans Devanagari (self-hosted, 400/600/700). Body 16–18 px, slip text 20–24 px.
- Tap targets ≥ 48 px; one primary action per screen; bottom-anchored primary button.
- Status = colour **+ icon + word** (never colour alone).
- Tier headers: ① Government free · ② Government low-cost (HRF / Jan Aushadhi) · ③ Private (always in this order, always numbered).
- Layout target: 360×740 (cheap Android), test at 320 px too.
- Desktop (>600 px): patient screens sit in a centred phone-width column (max ~480 px); the department radar uses
  full width. Check at 1366 px.

---

## 9. AI and Responsible AI (judging criterion — show it in-app on S8 and in the video)

| AI does | AI never does |
|---|---|
| Reads the prescription photo into text lines (Gemini vision) | Pick the medicine — the patient taps it (gate 1) |
| Ranks name candidates (fuzzy matcher, deterministic) | Decide a substitution — pharmacist decides (gate 2) |
| Optional plain-Hindi explanation of what a salt is | Give dosage / diagnosis / treatment advice |
| | See any patient identity (no login, no name, photo not stored) |

- **Fail-safe defaults:** low confidence → fewer options, not guesses; unknown → "Show this to the pharmacist".
- **Determinism where it matters:** exact composition key, DNS hard stop, freshness — plain code with tests.
- **Honest data:** every number has source + date; demo/simulated/synthetic labels on screen.
- **Privacy:** prescription image goes only to the OCR proxy, not stored or logged; signals are anonymous and
  facility-level.
- **Bias/access:** Hindi first, offline, low-end phones, no smartphone literacy assumptions (big buttons, icons).
- **Human oversight:** two human gates; the department radar is decision support, not automatic action.

---

## 10. Tests (Vitest, `src/core/*.test.ts`; all must be green before a PR merges)

| # | Test | Expect |
|---|---|---|
| T1 | metformin 500 IR vs metformin 500 SR | different keys, not alternatives |
| T2 | amlodipine 5 mg vs 10 mg | different keys |
| T3 | metoprolol succinate vs tartrate | different keys |
| T4 | FDC with one strength different | different keys |
| T5 | same FDC, components in different order | same key |
| T6 | any null field (strength/unit/form/release) | `null` key, never an alternative |
| T7 | warfarin (any DNS salt) | `hardStop: true`, `ja` and `private` are `null` |
| T8 | a row with `needs_review`/null key | never offered as alternative |
| T9 | Tier-0 product (name only) | plan says "show the pharmacist", no alternatives |
| T10 | freshness 11.9 h counter_tap | VERIFIED |
| T11 | freshness 12.1 h | ESTIMATED |
| T12 | freshness 72.1 h; and patient_report at 1 h | UNKNOWN; ESTIMATED (never VERIFIED) |
| T13 | airplane mode cold boot (manual, Playwright optional) | journey works with type-ahead |
| T14 | OCR returns garbage / times out | type-ahead fallback, no crash |
| T15 | location denied | facility picker, distances from facility |
| T16 | medicine not in DB | "Show this to the pharmacist", no alternatives |
| T17 | null price | renders "Price not available", never ₹0 |
| T18 | private outlet is nearer and cheaper than JA | tier order still govt → JA → private |
| T19 | brand on prescription whose key is on the CHC free list | counter slip shows the generic name + strength + form + release |
| T20 | key listed only at DH, facility is PHC | `listed: false` at PHC |
| T21 | banned-word scan over `src/` and `strings.ts` | zero hits for the banned list |
| T22 | Not given on a govt line | line moves to re-plan, a signal is stored with facility + key + ts only |
| T23 | name matcher: "Glycomet 5OO SR" (OCR zero→O) | top-3 contains the metformin 500 SR brand; score ≥0.45 |
| T24 | planner: 3 missing lines, one Kendra has 2 in stock VERIFIED | that Kendra is stop 1 |

---

## 11. 24-hour timeline (H0 = official start; adjust to the real start time)

| Time | Manoj | Jagriti | Checkpoint |
|---|---|---|---|
Issue numbers refer to `docs/ISSUES.md`.

| Time | Manoj | Jagriti | Checkpoint |
|---|---|---|---|
| H0–H1 | #34 ask organisers · #1 bootstrap · #2 types | Read CLAUDE.md + PLAN; set git identity; #4 i18n | Both can `npm run dev` |
| H1–H4 | #6 key · #7 freshness/geo · #8 bundle · #30 demo meds (with J) | #3 UI primitives · #5 store · #15 S1 Home | Core tests green; bundle loads |
| H4–H8 | #9 matcher · #10 free lists · #11 govtFree · #12 cascade · #19 signals | #16 S3 Confirm · #17 S4 Plan (mock → real) | **MVP-1: type-ahead → plan works end to end** |
| H8–H11 | #13 outlets · #14 sim stock + radar seed · #20 planner | #18 S5 Counter slip · #21 S6 Re-plan | **MVP-2: full journey offline** |
| H11–H12 | rest (stagger: one rests while the other tests) | | |
| H12–H15 | #25 deploy · #23 Gemini proxy · #24 S2 OCR | #22 S7 · #26 About-AI · #32 deck fixes | **Live URL on a real phone** |
| H15–H18 | #28 validator · #29 NHSRC (cut if late) · perf | #27 Radar · #33 counter mode (stretch) | **FEATURE FREEZE at H18** |
| H18–H21 | #35 bug bash (both) — fix only bugs | #35 bug bash; screenshots | **CODE FREEZE at H21** — only crash fixes after |
| H21–H23 | Record demo flows; backup video | #31 video edit | Video exported |
| H23–H24 | Submit; rehearse Q&A | Submit; rehearse | Submitted with 30 min buffer |

Rules: merge to `main` at least every 2 hours; `main` must always build and run the demo path. If a task is
>1.5 h late, cut the stretch items (S10 counter mode, `/api/explain`, `/api/signal`) — never the safety rules.

---

## 12. Demo and video

### 12.1 Judging criteria → what we show
| Criterion | Evidence in demo |
|---|---|
| Working solution | live phone, real URL, airplane mode |
| Technical architecture | 20-s diagram (§7) + "safety logic is code with tests" + test run screenshot |
| Innovation | government-first cascade + counter slip + Got it / Not given → shortage radar loop |
| Outcome / impact | saving per trip; unmet demand made visible for the department |
| Scalability | static PWA + CDN, data bundle per district, DVDMS integration path (§14) |
| Responsible AI | S8 panel, two human gates, hard stop, freshness labels, demo-data labels |

### 12.2 Demo prescription (synthetic, printed/handwritten by us)
Pick 4–5 lines whose keys exist in the bundle (verify in #28):
1. A **metformin 500 SR** brand → shows the SR≠IR catch (only SR alternatives offered).
2. An **amlodipine 5 mg** brand → listed free at PHC/CHC (NLEM P) → counter slip.
3. A **pantoprazole 40** brand → listed free; demo taps **Not given** → re-plan to JA with saving.
4. An **atorvastatin 10** brand → JA alternative, Kendra ESTIMATED freshness.
5. **Levothyroxine** (Thyronorm-type) → **hard stop** banner, no alternatives.

### 12.3 Video script (≈4 min) — owner Jagriti, Manoj records
1. 0:00–0:30 Problem: CAG numbers, the patient leaving the free counter for the private shop.
2. 0:30–0:50 Idea: government-free first, one trip, honest stock, and a signal back to the department.
3. 0:50–2:30 Live phone: photo → confirm (gate 1) → plan → counter slip → Not given → re-plan → summary.
   Show hard stop and SR≠IR. Turn on airplane mode and repeat with type-ahead.
4. 2:30–3:00 Radar (synthetic) — "the department finally sees unmet demand".
5. 3:00–3:30 Responsible AI panel + architecture + tests.
6. 3:30–4:00 Scale path (§14) + team.

---

## 13. Risks and fallbacks

| Risk | Fallback |
|---|---|
| Gemini key/quota/network fails at venue | type-ahead path is the primary demo; OCR is a bonus; pre-recorded OCR clip |
| Venue Wi-Fi down | phone hotspot; app works offline after first load; local `npm run preview` on laptop |
| Bundle too large/slow on phone | drop brand aliases, keep keyed products only; lazy-load names index |
| Free-list parsing of NHSRC PDF is slow | ship NLEM P/S/T levels only (already parsed) — NHSRC is a bonus |
| Demo medicine missing from data | choose another from `compositions.json` with `has_jan_aushadhi && has_nlem` |
| Merge conflicts | file ownership (§7.1 / CLAUDE.md §5); small PRs; `types.ts` changes in their own PR |
| A judge asks "is the stock real?" | "No — simulated, labelled on screen. Real stock comes from counter taps (S10) or DVDMS integration; we never fake a timestamp." |
| A judge asks "is substitution safe?" | exact key + DNS hard stop + pharmacist gate; we never say 'equivalent' |
| Pre-built code not allowed | confirm at registration (§15); data prep and docs are public-data work; code starts at H0 |

---

## 14. Scale path (for the pitch, not to build)
1. **District rollout:** same static app, one data bundle per district (outlets + facility list).
2. **DVDMS / UP eAushadhi read-only feed** of facility store stock → turns ESTIMATED into VERIFIED.
3. **Counter mode** (S10) at DDCs and Kendras: one tap per medicine per day.
4. **Shortage radar** feeding UPMSCL indent planning; daily digest to district drug warehouse.
5. **Pharmacist-verified composition data** (replace `demo_unverified`), and UP's official EDL when published.
6. Integration with ABHA/ORS registration slips (future, with consent).

### 14.1 Pitch deck fixes (owner Jagriti, #30)
- "2017 CAG" → **CAG Report No. 2 of 2019** and **Report No. 8 of 2024**.
- NSQ count: replace "287" with the number from the latest CDSCO NSQ alert (cite the month), or drop it.
- Update the stale FSDA date.
- Replace any unverified statistic with figures from §1 only (e.g. drop "45% IPD" and "13.77%").
- Add the strongest new evidence: "dispensing is not recorded in DVDMS" and "no grievance mechanism for free drugs" (CAG).
- Remove "pharmacist confirms every swap" → replace with "we show the same composition; the pharmacist decides".
- Remove the unverified getjanmeds reference.
- Reorder the story to **government free first**, then JA, then private last.

---

## 15. Open questions (answer early on day 1)
1. **Organisers:** is pre-collected public data and pre-written planning allowed? Is any pre-written code allowed? (Assume **no code** before H0.)
2. Final deliverable format: live demo, video length, slide count, repo link?
3. **Stack:** React (this plan) vs plain JS. Default React; switch to plain JS only if neither of us has shipped React before — decide in the first 15 minutes.
4. Add more salts (now 58, ~13% of JA medicines)? Only if time remains after MVP-2; the demo medicines must be covered first.
5. Is a Gemini API key available (free tier) for the team? Who holds it (Manoj, as a Pages secret)?
