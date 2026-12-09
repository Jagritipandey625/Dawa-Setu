# Dawa Setu — End-to-End Build Plan v2 (AI Kaushal Hackathon 2026, Finals 8–9 Dec, IIIT Lucknow)

> Read `CLAUDE.md` first (rules). This file is the **what** and **how**. `docs/ISSUES.md` is the **who** and **when**.
> `docs/RESEARCH_GOVT_FREE_MEDICINE.md` holds the cited research behind §2–§3. `docs/DECISIONS.md` logs decisions.
> Team: **Manoj** (core logic, data, server functions, PWA, deploy) · **Jagriti** (UI, screens, Hindi copy, radar,
> sample sheets, About-AI, video).
>
> **What changed in v2 (8 Dec 2026):** the mentors confirmed we may use **dummy data**. The goal is now to
> **demonstrate the complete system working**, not a cut-down MVP. v2 merges Jagriti's trust-layer plan
> (live stock from outlet sheets, confidence engine, real radar signals, strip check) into this plan. Every
> feature is built; where real-world data or a partner integration does not exist yet, it runs on **realistic
> dummy data** that is **clearly labelled** in the app (§5.0, §16).

---

## 0. TL;DR

- **Problem:** UP gives OPD medicines **free** at government facilities, but patients often leave the counter
  without some of them. They then buy **branded medicine at full price** from the private shop outside,
  because they don't know (a) which generic to ask for, (b) that a cheaper government generic (Jan Aushadhi)
  exists nearby, or (c) where to go next. The department doesn't know which medicines ran out where,
  because counter stock is not digital.
- **Product:** a Hindi-first, offline-capable phone web app. Photo of the prescription → patient confirms
  each medicine → for each one, a fixed order: **free government list → government low-cost (HRF / Jan Aushadhi)
  → private (last)** → a **counter slip** to show at the free dispensary → **Got it / Not given** taps →
  re-plan only the missing medicines in the fewest stops.
- **Trust layer (v2):** stock comes from each **outlet's own inventory sheet** (Google Sheets, read server-side)
  plus **pharmacist counter taps** plus **patient taps**; a tested **confidence engine** turns those signals
  into one plain badge ("Available · 3 h ago, from the store's stock sheet"). Every "Not given" becomes an
  anonymous **shortage signal** on a live **department radar**. A **strip check** looks a medicine batch up
  in CDSCO's "Not of Standard Quality" lists.
- **AI:** Gemini reads the prescription (and the strip) photo, with a mandatory human tap to confirm. All
  medical-safety logic (exact composition match, do-not-substitute, freshness, confidence, batch match) is
  **deterministic code with tests**. AI never decides a substitution or declares a strip safe.
- **Data:** real public data where we have it (§5.1); **realistic dummy data** where it does not exist publicly
  (stock, patient taps, sample outlet sheets, demo strips) — generated with fixed seeds and realistic
  distributions, tagged in the data and labelled on screen (§5.0).
- **Demo goal:** a 3–5 min video plus a live two-phone demo: photo → one-trip plan in under 60 s, one **hard
  stop**, one **SR≠IR catch**, a **Not given** re-plan, a **sheet edit / counter tap that changes the badge
  live**, the **radar updating** from a tap, a **strip check**, and **airplane mode**.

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
| Jan Aushadhi Kendras must stock **200 commonly used medicines** (since Sep 2024) | PMBI stocking mandate (news, verify before quoting on a slide) |
| CDSCO publishes **monthly** lists of drug batches found **Not of Standard Quality** (NSQ) / spurious | CDSCO "Latest Alerts" page |

**Do not quote** these (not re-verified): "45% IPD", "13.77% of orders fully supplied", "UPMSCL public stock dashboard",
"60% of out-of-pocket spending is medicines". The deck's "2017 CAG" → **CAG 2/2019 and 8/2024**; NSQ "287" → use the
count from the latest CDSCO monthly alert (cite the month) or drop it.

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
   DVDMS tracks warehouse/store stock, not counter dispensing. Hospitals may buy locally (up to 20% of the budget).
5. **If an item is not given:** the patient is told to "buy from the market" → usually the private chemist at the
   gate, brand at full MRP. Low-cost government options exist but are not pointed to: **HRF counters** (KGMU:
   22 counters, up to 70% cheaper), **Jan Aushadhi Kendras** (on campus at some hospitals; 286 in Lucknow).
6. **Grievance:** UP has **no grievance mechanism for free drugs** (CAG 2019). National FDSI guidelines ask for a
   **104** helpline + SMS/web. We show only verified channels, as information.
7. **Quality:** CDSCO and state labs publish monthly NSQ/spurious batch lists as PDFs. A patient has no simple way
   to check whether the batch in their hand is on one.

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
| G8 | **No trustworthy stock signal anywhere** — every locator shows a static dot or nothing; patients walk to a shop that is out | patient |
| G9 | **NSQ batch lists are PDFs** nobody at the counter reads | patient safety |

---

## 3. How Dawa Setu fills each gap

| Gap | Feature | Screen |
|---|---|---|
| G1 | **Counter slip**: for each brand on the prescription, the **generic name + strength + form + release type** in big text, to show at the DDC | S5 |
| G2 | **"Listed as free"** badge per medicine for the chosen facility level (NLEM 2022 levels + NHSRC facility EDL + AAM EML); wording is always "listed", never "you will get it" | S4 |
| G3 | After **Not given**: on-campus HRF / JA counter first (if the facility has one), then same-composition **Jan Aushadhi** product, price per unit, saving vs the brand, nearest Kendras with distance and stock badge | S6 |
| G4 | **One-trip plan**: groups all missing medicines into the fewest stops (the outlet most likely to have most of them first) | S6, S7 |
| G5 | Every **Not given** (and every **Got it**) creates an anonymous signal `{facilityId, key, status, ts, source}` → **live department radar**. This is the first **prescribed-vs-given record** the system has ever had | S9 |
| G5b | "Listed as free" lets the patient ask by generic name; a "Medicine not given — complaint" info card shows the verified channel (104) — no auto-filing | S6 |
| G6 | **Exact composition key** + **do-not-substitute hard stop** + **two human gates**, all tested | core |
| G7 | Hindi first, large text, ≥48 px buttons, works **offline** after first load | all |
| G8 | **Trust layer**: outlet inventory sheets + counter taps + patient taps → **confidence engine** → one badge with its timestamp, source and a "How do we know?" explainer | S4, S6, S10 |
| G9 | **Strip check**: type or photograph product + batch + maker → match against parsed CDSCO NSQ lists → calm "pause and ask the pharmacist" card | S11 |

**Tier ② is "government low-cost", not just Jan Aushadhi:** when the facility has an on-campus HRF counter or
Jan Aushadhi Kendra (data field `lowCostOnCampus`), show it first inside tier ②, then the nearest Kendras.
This keeps the patient inside the public system.

**Grievance (only verified info):** on S6, a small "Complaint" card: "Free-list medicine not given? National health
helpline 104" — text only, no auto-filing, no promises. Add a UP-specific channel only after verifying it.

**Why this is new (for the pitch):** no state has a live public facility stock view (AP only plans one), UP has
no record of prescribed-vs-given, and NSQ lists are unsearchable PDFs. Dawa Setu creates the record **from the
patient's side**, reads stock **from the outlet's own sheet** with zero hospital-software change, and makes the
NSQ list usable at the counter.

**What we deliberately do NOT do:** no ordering or delivery, no payment, no patient login, no inter-hospital
transfer promise, no dosage advice, no private pharmacy before government options, no "fake / genuine" verdict
on a strip.

---

## 4. Product

### 4.1 Users
- **Primary:** patient or attendant at a UP government OPD in Lucknow, Hindi-speaking, Android phone.
- **Secondary:** a DDC / Kendra / private-store pharmacist who keeps an inventory sheet or taps stock in counter mode.
- **Tertiary:** a district health officer looking at the shortage radar.

### 4.2 Main journey (the demo path)

```
S1 Home ──► S2 Photo/OCR ──► S3 Confirm medicines (human gate 1) ──► S4 Medicine plan (tiers + stock badges)
                    │                                                  │
                    └── offline / OCR fails ──► S3 type-ahead          ▼
                                                     S5 Counter slip (show at DDC) — Got it / Not given
                                                                       │ (any Not given)        │ every tap
                                                                       ▼                        ▼
                                  S6 Remaining plan: HRF/JA on campus → Kendras → private (last)   signal → S9 radar
                                                                       ▼
                                                     S7 Trip summary (free / bought / saved)
Side screens: S8 About AI, data & "what's real" · S9 Department radar (#radar) · S10 Counter mode (#counter)
              S11 Check a strip (#strip, also a button on S1 and S7)
```

Two-phone demo: phone A = patient (S1→S7), phone B / laptop = counter mode (S10) + radar (S9). A counter tap or a
sheet edit on B changes the badge on A after "Refresh stock"; a "Not given" on A appears on the radar on B.

### 4.3 Screens (owner: Jagriti; logic from `src/core` by Manoj)

| ID | Screen | Content | Must-haves |
|---|---|---|---|
| S1 | **Home** | App name + tagline; "Take a photo of the prescription" (primary), "Type the medicine name" (secondary), "Check a medicine strip" (tertiary); **"Which hospital are you at?"** facility picker (nearest govt facilities if location allowed, else searchable list); language toggle | Demo-data ribbon; works offline |
| S2 | **Photo / OCR** | Camera or gallery input → compress to ≤1600 px JPEG → `/api/ocr` → "Reading the prescription…" | 8 s timeout (D10) → S3 type-ahead with "Couldn't read the photo — type the name" |
| S3 | **Confirm medicines** | One card per line: OCR text as read + **top-3 candidate chips** (none pre-selected) + "None of these → type the name"; add/remove line | **Human gate 1**; score <0.45 → no chips; Tier-0 (name-only) items marked "Composition not known — show this to the pharmacist" |
| S4 | **Medicine plan** | Per medicine card: `CompositionLine`; ① govt badge ("Listed as free · CHC level" + source chip) **plus the facility counter's stock badge**; ② JA price/unit + saving + nearest Kendra badge; ③ private = legal max price; hard-stop banner when DNS | Fixed tier order; no ✅ on alternatives; `SourceChip` on every number |
| S5 | **Counter slip** | Big-type list "Ask for these medicines at the counter": generic, strength, form, release (brand in small text). Each row: **Got it** / **Not given**, one tap, undo toast | Text ≥20 px; works offline; every tap records a signal |
| S6 | **Remaining plan** | Only the not-got medicines: on-campus HRF/JA card, then stops "In one trip" (JA first, private last) with distance, `StockBadge` per medicine, ₹/unit, Maps link, "Refresh stock"; complaint card | "Available" only when VERIFIED + recently in; null price → "Price not available" |
| S7 | **Trip summary** | Got free: N · JA: N (₹x) · Private: N · **Saved ≈ ₹y vs brand MRP** (only where both prices exist) · "Shared anonymously with the department" · "Check a strip" button | Saving only from known prices |
| S8 | **About AI, data & what's real** | What AI does / doesn't do; the two human gates; data sources with dates; the **status table** (§16: implemented / demo data / needs integration); privacy; limits | Linked from every footer |
| S9 | **Department radar** (`#radar`) | Facility × medicine "Not given" counts (7 days), trend, top 10, filter by level; live: polls `/api/signal` every 10 s | Demo label beside report counts; searchable full-width report directory on desktop |
| S10 | **Counter mode** (`#counter`) | Pharmacist picks outlet → medicine list → one tap "In stock / Out" → `/api/stock/tap` (KV) + local → patient view shows VERIFIED "from the counter, just now" | Labelled "demo counter mode"; works offline (queues the tap) |
| S11 | **Check a strip** (`#strip`) | "Take a photo of the strip" (Gemini pre-fills) or 3 big fields: product, batch no, maker → match against NSQ list → result card | Never "fake"; no-match says "not a guarantee"; shows which months were checked |

### 4.4 Copy rules (summary — full list in `CLAUDE.md` §2)
- Govt: "Listed as free (CHC level)" — never "You will get it free".
- Alternative: "Same composition — show this to the pharmacist".
- Stock badge words (decided by §6.9, never by the UI):
  - recently in + VERIFIED → "Available · 2 h ago, from the store's stock sheet" / "… from the counter"
  - recently in + ESTIMATED → "Possibly available · 30 h ago"
  - recently out → "Reported out · 3 h ago"
  - mixed → "Mixed reports — ask first"
  - unknown → "Stock not known"
  - plus one evidence line, e.g. "Store sheet updated 9:05 · 2 patients got it today", and a "Demo" tag on demo rows.
- Price null: "Price not available". Demo price: value + "Demo price" chip. NPPA: "Legal maximum price (NPPA, <date>)".
- Hard stop: "Do not change this medicine without your doctor's advice" — no alternatives rendered at all.
- Strip: flagged → "This batch is on CDSCO's <category> list (<month>). Pause and ask the pharmacist."
  No match → "Not on the lists we checked (<months>). This is not a guarantee."

---

## 5. Data

### 5.0 Data policy (v2) — real where we have it, realistic dummy where we don't

Mentors confirmed (8 Dec 2026, `docs/DECISIONS.md` D2) that dummy data is acceptable. We use it to show the
complete system, under these rules:

1. **Real first.** Use the collected public data (§5.1) wherever it covers the need. Never replace real data with
   dummy data.
2. **Dummy only where data does not exist publicly** (stock, patient taps, outlet sheets, counter taps, demo strips,
   and prices that are missing for a demo medicine). Every such row carries `dataSource`/`demo: true` and the UI
   shows a **"Demo"** tag next to it; the ribbon says "Demo data — stock and reports are simulated".
3. **Realistic, not random.** Generators use fixed seeds and distributions grounded in public facts (§5.4):
   CAG stock-out rates by level, the JA 200-medicine mandate, OPD hours, real batch-number and expiry formats.
4. **Never harm a real party.** Dummy *quality* data (NSQ "flagged" batches) uses **fictional manufacturers only**
   — never a real company's name. Dummy stock at a real outlet is fine because it is tagged and labelled demo.
   No real person's name anywhere (sheets use roles: "Pharmacist").
5. **Never use real prescriptions.** Demo prescriptions and strips are made by us with fictional doctors and no
   real hospital letterhead or logo.
6. **Provenance is machine-readable.** `meta.json` lists every file with `kind: 'real' | 'derived' | 'demo'`,
   source and date; the S8 status table is rendered from it.

### 5.1 Real inputs (already collected; see `data/INGESTION_LOG.md`)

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

**Real, still to fetch (public):** the latest **2–3 monthly CDSCO NSQ/spurious alert PDFs** (central + state lab
lists) from the CDSCO "Latest Alerts" page → `data/raw/cdsco_nsq_<yyyy_mm>.pdf` (§5.7).

`tier0_names.csv` (254k brand names, 36 MB) stays **out** of the repo; type-ahead uses the 37,987 product names.

### 5.2 Facility levels and the free list (the core government feature)

```
FacilityLevel = 'SC' | 'PHC' | 'CHC' | 'DH' | 'MC'     (Sub-centre, AAM-PHC/UPHC, CHC, District Hospital, Medical College)
NLEM level P → PHC, CHC, DH, MC     S → CHC, DH, MC     T → MC
NHSRC facility EDL section → that level (and above, if the doc says so — check while parsing)
AAM-PHC EML → PHC
```
- Output `free_lists.json`: `composition_key → [{ level, source, sourceRef, match }]`.
- A key is "listed at level L" if **any** source lists that **exact key** at L.
- If a source row has **no strength**, match on `salt_id + dosage_form + release_type` and mark
  `match: "molecule_form"` → UI says "This medicine (in this form) is listed as free — ask about the strength at the
  counter". Never use that row to **suggest an alternative**; it only labels the prescribed medicine.
- Header disclaimer everywhere: *"National list (NLEM/NHSRC) — UP's own list may differ"*.

### 5.3 Outlets (real)
- **Govt facilities** (`outlets.govt`): curate **15–25** Lucknow government facilities from the OSM list +
  public knowledge (KGMU, Balrampur Hospital, Civil Hospital/SPM, RML Institute, Lok Bandhu, Ram Sagar Mishra,
  Bhaurao Deoras, Rani Laxmi Bai, several CHCs/UPHCs). Fields: `id, name, nameHi, level, lat, lng, osmId,
  ownershipSource, lowCostOnCampus`.
- **`lowCostOnCampus`** (real/derived only): KGMU → HRF counters (Amar Ujala, 7 Dec 2025); any JA Kendra whose
  PMBI address names a government hospital campus → `{kind: 'ja'}` with the Kendra as source.
- **Jan Aushadhi Kendras**: all 212 with `locationAccuracyKm` ("about X km" when > 1 km).
- **Private**: the 23 OSM pharmacies (+ a few added manually from public listings), shown last.

### 5.4 Realistic demo data (generated; `scripts/data/make_demo_data.py`, fixed seed 20261208)

All rows `dataSource` ≠ `live_sheet`, and `_demo: true` at file level. Ages are stored as `ageHours` and turned into
timestamps at load (`lastUpdatedAt = loadTime − ageHours`) so the demo looks right whenever it runs.

| Demo dataset | Realism rules (with the public fact behind each) | File |
|---|---|---|
| **D1 Govt DDC stock** (per facility × free-list key) | In-stock share by level, informed by CAG 8/2024 (Lucknow PHCs: 7–10 of 20 sampled drugs never available): PHC ≈ 55–65%, CHC ≈ 70%, DH ≈ 80%, MC ≈ 85%. Stock-outs cluster (same key out at several nearby facilities). Updated by "counter_tap", ages mostly 1–10 h during OPD days | `stock.demo.json` |
| **D2 Jan Aushadhi Kendra stock** | 200-medicine mandate → the top-200 JA products ≈ 90% in stock at each Kendra; the rest ≈ 50%; ages 2–48 h; ~10% of Kendras have no recent update (UNKNOWN) | `stock.demo.json` |
| **D3 Private store stock** | Common brands ≈ 95% in stock; ages 6–72 h; mostly `patient_report` (stores rarely report) | `stock.demo.json` |
| **D4 Sample outlet sheets** (3: the real on-campus Kendra at Balrampur Hospital, Balrampur's dispensing counter, the nearest real private pharmacy) | The columns of our field kit's stock sheet (`data/field/pharmacy_stock_template.xlsx`) with a leading `medicine_id`: `medicine_id, checked_at, outlet_id, outlet_name, product_name_on_pack, composition_on_pack, dosage_form, release_type, pack_size, pack_unit, mrp_on_pack_inr, selling_price_inr, stock_status (IN_STOCK/LOW/OUT/UNKNOWN), quantity_units, expiry_month_year, checked_how, checked_by_role, notes`. Real product names and MRPs; quantities in pack multiples; expiry 6–30 months ahead; roles only. 85–130 rows each; times written for the demo slot (`--anchor`) | `data/demo/sheets/*.csv` → imported into Google Sheets |
| **D5 Patient tap history** (radar seed) | ~1,500 anonymous taps over 14 days across the govt facilities; ~60% "Got it", ~40% "Not given" overall (CAG: 60% of OPD patients did not get *all* medicines); OPD hours 08:00–14:00 with a 10:00–12:00 peak; Monday peak, Sunday near zero; 4–6 "hotspots" (a key short at 2–3 facilities for several days) so the radar tells a story | `radar.seed.json` |
| **D6 Demo NSQ entries** | 2 entries in the exact CDSCO row format, **fictional manufacturer names** (checked not to exist), real product names, batch numbers matching the printed demo strip | added to `nsq.json` with `demo: true` |
| **D7 Demo prices** | Only for demo medicines missing a price: median ppu of same-key products; `priceSource: 'demo'` → "Demo price" chip | in `products.min.json` |
| **D8 Demo strips + prescription** | Printed mock strip labels (product, batch, mfg/exp, fictional maker) and a handwritten prescription with a fictional doctor | `docs/demo/` |

### 5.5 The app bundle (`public/data/`, generated by `npm run data:build`, budget ≤ 3.5 MB gzipped total)

| File | Shape |
|---|---|
| `meta.json` | `{ schemaVersion, version (content hash), dataAsOf, files: [{ name, kind: 'real'|'derived'|'demo', bytes, gzipBytes, sha256, sources: [{id, name, url, date}] }], counts, nsqMonths }` — no build timestamp, so re-runs are byte-identical |
| `products.min.json` | `{ kind: 'derived', salts: { saltId → name }, keys: string[], products: { id, n, a? (only aliases the matcher can't derive), t ('ja'|'brand'), k (index into keys | null), mrp, ppu, ps (price source id), pd (price date), dns? (1), c/f/r only when k is null }[] }`. Keyed rows read components/form/release back from the key (the builder checks they match), keeping the file < 5 MB |
| `compositions.min.json` | `{ kind: 'derived', compositions: key → { ids (cheapest first), ja (JA product id|null), cheapestPpu, nlem (0|1) } }` |
| `free_lists.json` | §5.2 |
| `nppa.json` | `key → { ceilingPpu, date, sourceRef }` |
| `outlets.json` | govt + ja + private with `kind` |
| `stock.demo.json` | compact (D1–D3, ~58k rows): `{ kind: 'demo', outlets: string[], keys: string[], sources: VerificationSource[], rows: [outletIdx, keyIdx, inStock 1|0, ageHours|null, sourceIdx][] }`; the loader expands rows to `StockRow` with `dataSource: 'simulated'` |
| `radar.seed.json` | `{ kind: 'demo', signals: { facilityId, key, status, ageHours, source: 'patient_tap' }[] }` (D5) |
| `nsq.json` | §5.7 |
| `safety.json` | DNS salts + reasons |

Server-side only (not in the client bundle): `functions/api/_data/med_ids.json` = `medicine_id → key` map used by
`/api/stock` to validate sheet rows (generated by `data:build`).

### 5.6 Validator (`npm run data:validate`; any failure = red build)
1. For every product with `k`: rebuilding the key from `c, f, r` gives the same `k`; components sorted; `r` non-empty.
2. Any `k` containing a DNS salt → `dns: true`.
3. No product row claims `verified`; every stock row has a `dataSource`; every file in `public/data/` is in `meta.json`
   with a `kind`.
4. No price is `0` (null is allowed); every non-null price has a source id and date; `priceSource: 'demo'` only on
   demo medicines.
5. Every `free_lists` key exists in `compositions` **or** is marked `match: "molecule_form"`.
6. Every outlet has lat/lng inside the Lucknow bounding box (26.6–27.1 N, 80.7–81.2 E) and a source.
7. Demo medicines (§12.2) all resolve to a key and have JA + stock rows; all three freshness states and all four
   outlooks appear on the demo path.
8. Every `nsq.json` row with `demo: true` has a manufacturer from the fictional list; no real manufacturer is
   `demo: true`.
9. Every `medicine_id` in `data/demo/sheets/*.csv` exists in `med_ids.json`.
10. Total gzipped size of `public/data/` ≤ 3.5 MB.

### 5.7 CDSCO NSQ data (`scripts/data/parse_nsq.py` → `public/data/nsq.json`)
- Input: the latest 2–3 monthly CDSCO alert PDFs (central lab list + state lab list). Columns seen in recent alerts:
  serial no., product name, batch no., date of manufacture, date of expiry, manufactured by, NSQ result / reason
  (e.g. assay, dissolution, description, identification, sterility), drawn by / reporting lab.
- Output rows: `{ product, batchNo, manufacturer, mfgDate, expDate, reason, lab, category: 'NSQ'|'spurious'|'misbranded',
  alertMonth, sourceUrl, demo: false }`.
- The column layout changes between months: the parser handles each layout it has seen and writes every row it
  can't parse to `data/nsq_unparsed.csv` — **never guesses**. `meta.json.nsqMonths` lists the months covered.
- **Fallback (blocker plan):** if no month parses cleanly in 2 h, ship the rows that did parse plus the D6 demo
  entries, and say on S11 exactly which months are covered.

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
counterSlip(product, level, freeLists, bundle) -> AskFor   // { genericName, strength, form, release, jaProductName }
```
- For a **brand**, `askFor` = the generic description built from components (salt name + strength + form +
  release), and the JA product name if one exists with the same key.
- For a DNS medicine: `askFor` = the exact prescribed medicine; `jaProductName: null`; no alternative text.

### 6.4 Freshness — `freshness.ts`
```ts
export function confidenceOf(r: { lastUpdatedAt: string|null; verificationSource: string }, now: Date): Confidence {
  if (!r.lastUpdatedAt) return 'UNKNOWN';
  const h = (+now - +new Date(r.lastUpdatedAt)) / 3_600_000;
  if (r.verificationSource === 'patient_report') return h <= 72 ? 'ESTIMATED' : 'UNKNOWN';
  if (h <= 12) return 'VERIFIED';          // counter_tap or outlet_sheet
  if (h <= 72) return 'ESTIMATED';
  return 'UNKNOWN';
}
```

### 6.5 Cascade — `cascade.ts`
```ts
import { CASCADE } from './types';                 // order is a constant, never sorted
buildMedicinePlan(line, ctx) -> PlanLine {
  hardStop: dns,                                  // if true: no alternatives in any tier
  govt:    { listed, match, sources, askFor, counter: rankOutlet(facility) },   // §6.3 + facility DDC stock
  ja:      hardStop ? null : { product (same key), ppu, saving, outlets: rankOutlets('ja') },
  private: hardStop ? null : { ceilingPpu, ceilingSource, outlets: rankOutlets('private') },
}
```
- `ctx` = facility, location, bundle, merged stock rows (§6.10), signals, now.
- Saving = `(prescribed.ppu − ja.ppu) × qty` only if both non-null; else `null`.
- Within a tier, outlets are ranked by: outlook (recently_in > mixed > unknown > recently_out) → confidence
  (VERIFIED > ESTIMATED > UNKNOWN) → distance. Tier ② lists `lowCostOnCampus` before Kendras.

### 6.6 Planner (re-plan, fewest stops) — `planner.ts`
- Input: missing lines (after Not given), user location, ranked outlets.
- Greedy set cover: pick the outlet (JA first, private only for lines JA can't cover) that covers the most
  missing lines with outlook `recently_in` (then `mixed`), tie-break by distance; repeat. Max 3 stops; leftover
  lines show "Stock not known — ask at a nearby Kendra" with the nearest Kendras.
- Output: ordered stops `{ outlet, lines[], distanceKm, mapsUrl }`.

### 6.7 Geo — `geo.ts`
- Haversine km; `mapsUrl(lat,lng) = https://www.google.com/maps/dir/?api=1&destination=${lat},${lng}`.
- If outlet `locationAccuracyKm > 1` → show "about X km".
- Location denied → facility picker; distances computed from the chosen facility.

### 6.8 Patient signals — `signals.ts`
- On **Got it** or **Not given**: `record({facilityId, outletId?, key, status: 'got'|'not_given', now})` → append to
  `localStorage['ds.signals']` with **exactly** `{facilityId, key, status, ts, source: 'patient_tap'}` (T30), and
  queue a POST to `/api/signal` (§7.6) when online. No location finer than the facility, no user data.
- A "Got it" at an outlet also feeds the confidence engine for that `(outlet, key)` as an `in_stock` signal;
  "Not given" as `out_of_stock`.
- `aggregate(seed, local, remote, now, days=7)` → `[{facilityId, key, notGiven, got, last}]` for the radar.

### 6.9 Confidence engine — `stockScore.ts` (pure, injected `now`)
Input: all stock evidence for one `(outlet, key)` in the last 72 h — the newest outlet-sheet row, the newest counter
tap (a newer one replaces the older: it is the outlet's current state, DECISIONS D9), and every patient signal
(local + remote). Each piece gets a weight `w = base(source) × 0.5^(ageHours / halfLife)`:

| Source | base | halfLife |
|---|---|---|
| `outlet_sheet` | 1.0 | 24 h |
| `counter_tap` | 1.0 | 24 h |
| `patient_report` / patient signal | 0.5 | 12 h |

`in_stock` adds `+w`, `out_of_stock` adds `−w`. Output `StockOutlook`:
- `evidence = Σw`; `evidence < 0.1` → `outlook: 'unknown'` (was 0.5; changed so one patient tap can count, T27 — DECISIONS D8).
- else `net = Σ signed w`; `net > 0.3·evidence` → `recently_in`; `net < −0.3·evidence` → `recently_out`; else `mixed`.
- `newest` = the most recent piece (source + ts) → `confidenceOf(newest)` gives VERIFIED/ESTIMATED/UNKNOWN.
- `strength` = 1–5 (evidence bucketed) — shown only inside the "How do we know?" sheet, never as a probability.
- `lines`: up to 3 evidence lines for the UI ("Store sheet updated 09:05", "2 patients got it today").
- Badge word mapping is in §4.4. **"Available" only when `recently_in` and VERIFIED.**

### 6.10 Stock merge — `stockMerge.ts`
Order of precedence for the same `(outletId, key)`: live sheet row (`/api/stock`) → counter tap (KV or local) →
demo row. All pieces still go to the confidence engine as evidence; the merge only picks the **primary** row
shown in the evidence line. Live fetch: 4 s timeout, result cached in `localStorage['ds.stock']` for offline.

### 6.11 Strip check — `stripCheck.ts`
```ts
checkStrip({ product, batchNo, manufacturer }, nsq) -> { result: 'flagged'|'no_match'|'need_more', matches: NsqRecord[], monthsChecked }
```
- Normalize batch (uppercase, strip spaces, `-`, `/`, `O`→`0` only inside digit runs).
- **Exact match on batch**, and **product or manufacturer must also agree** (fuzzy ≥0.6) — batch alone can collide.
- Batch only, no product/maker → `need_more` ("Add the product or maker name").
- Never returns "safe", "genuine" or "fake".

---

## 7. Architecture

```
┌────────────── Phone browser (PWA, offline after first load) ─────────────────┐
│ React screens (src/screens) ── Zustand store (src/store, localStorage)        │
│        │                                                                     │
│        ▼                                                                     │
│ src/core (pure TS): nameMatcher · compositionKey · govtFree · cascade ·       │
│   freshness · stockScore · stockMerge · planner · geo · signals · stripCheck  │
│        ▲                                                                     │
│ src/data: loadBundle ◄── public/data/*.json (precached)                       │
│           liveStock  ◄── /api/stock (4 s timeout, cached) · signalsSync        │
└────────┬─────────────────────────────────────────────────────────────────────┘
         │ only when online; every call has a timeout and an offline fallback
         ▼
 Cloudflare Pages Functions (secrets live here, never in the browser)
   /api/ocr          Gemini vision → JSON lines (prescription | strip mode)
   /api/stock        Google Sheets API (read-only) for each outlet sheet → validate → rows; + KV counter taps
   /api/stock/tap    counter mode writes {outletId, key, status, ts} to KV
   /api/signal       anonymous patient signals → KV; GET aggregates for the radar
   /api/explain      (optional) plain-Hindi explanation of a composition; cached; never decides anything
```

### 7.1 Folder layout
```
Dawa-Setu/
  CLAUDE.md  README.md  .gitignore  .gitattributes  .npmrc  .githooks/commit-msg  wrangler.toml
  docs/        PLAN.md ISSUES.md RESEARCH_GOVT_FREE_MEDICINE.md DECISIONS.md DEMO_SCRIPT.md demo/
  data/        inputs (see §5.1) + scripts/ (original Python) + demo/sheets/*.csv (D4)
  scripts/data/ build_bundle.py  build_free_lists.py  parse_nhsrc_edl.py  curate_govt_facilities.py
               make_demo_data.py  parse_nsq.py  validate_bundle.py
  public/      data/ (generated)  icons/  favicon.svg   (font: @fontsource npm package, bundled)
  functions/api/ ocr.ts  stock.ts  stock/tap.ts  signal.ts  explain.ts  _data/med_ids.json  _lib/
  src/
    core/      types.ts compositionKey.ts nameMatcher.ts govtFree.ts freshness.ts stockScore.ts stockMerge.ts
               cascade.ts planner.ts geo.ts signals.ts stripCheck.ts   + *.test.ts
    data/      loadBundle.ts  liveStock.ts  signalsSync.ts
    store/     session.ts  (step machine: home→capture→confirm→plan→slip→replan→summary)
    ui/        SourceChip StockBadge HowWeKnowSheet DemoTag CompositionLine TierHeader HardStopBanner
               DemoRibbon BigButton UndoToast AppShell …
    screens/   S1Home … S11Strip, About, Radar, Counter
    i18n/      strings.ts
    App.tsx main.tsx index.css
```

### 7.2 Type contract (`src/core/types.ts` — change only in its own PR)
```ts
export type CompositionKey = string & { __brand: 'CompositionKey' };
export type FacilityLevel = 'SC' | 'PHC' | 'CHC' | 'DH' | 'MC';
export type Confidence = 'VERIFIED' | 'ESTIMATED' | 'UNKNOWN';
export type Tier = 'govt_free' | 'jan_aushadhi' | 'private';
export const CASCADE = ['govt_free', 'jan_aushadhi', 'private'] as const satisfies readonly Tier[];

export type VerificationSource = 'counter_tap' | 'outlet_sheet' | 'patient_report';
export type StockDataSource = 'simulated' | 'counter_mode' | 'sample_sheet' | 'live_sheet';
export type Outlook = 'recently_in' | 'recently_out' | 'mixed' | 'unknown';

export interface Comp { saltId: string; saltName: string; strengthValue: number|null; strengthUnit: string|null }
export interface Product {
  id: string; name: string; aliases: string[]; kind: 'ja' | 'brand';
  key: CompositionKey|null; components: Comp[]; dosageForm: string|null; releaseType: string|null;
  mrp: number|null; ppu: number|null; priceSource: string|null; priceDate: string|null;
  dns: boolean; dataStatus: 'demo_unverified';
}
export interface SourceRef { id: string; label: string; date: string|null; url?: string; demo?: boolean }
export interface Outlet {
  id: string; name: string; nameHi?: string; kind: 'govt' | 'ja' | 'private'; level?: FacilityLevel;
  lat: number; lng: number; locationAccuracyKm: number; address?: string; source: SourceRef;
  lowCostOnCampus?: { kind: 'hrf' | 'ja'; note: string; source: SourceRef }[] | null;   // govt facilities only
}
export interface StockRow {
  outletId: string; key: CompositionKey; status: 'in_stock' | 'out_of_stock';
  lastUpdatedAt: string|null; verificationSource: VerificationSource; dataSource: StockDataSource;
}
export interface PatientSignal {            // exactly these five fields (T30)
  facilityId: string; key: CompositionKey; status: 'got' | 'not_given'; ts: string; source: 'patient_tap';
}
export interface StockOutlook {
  outlook: Outlook; confidence: Confidence; strength: 1 | 2 | 3 | 4 | 5 | null;
  newest: { source: VerificationSource; ts: string; dataSource: StockDataSource } | null;
  lines: string[];                          // i18n keys + params, rendered by the UI
}
export interface RankedOutlet { outlet: Outlet; distanceKm: number|null; stock: StockRow|null; outlook: StockOutlook }
export interface RxLine { id: string; rawText: string; candidates: Product[]; chosen: Product|null }
export interface AskFor { genericName: string; strength: string|null; form: string|null; release: string|null; jaProductName: string|null }
export interface PlanLine {
  rxLineId: string; product: Product; hardStop: boolean;
  govt: { listed: boolean; match: 'exact'|'molecule_form'|null; sources: SourceRef[]; askFor: AskFor; counter: RankedOutlet|null };
  ja: { product: Product; ppu: number|null; saving: number|null; outlets: RankedOutlet[] } | null;
  private: { ceilingPpu: number|null; ceilingSource: SourceRef|null; outlets: RankedOutlet[] } | null;
  status: 'pending' | 'got_govt' | 'got_ja' | 'got_private' | 'not_got';
}
export interface NsqRecord {
  product: string; batchNo: string; manufacturer: string; mfgDate: string|null; expDate: string|null;
  reason: string|null; lab: string|null; category: 'NSQ' | 'spurious' | 'misbranded';
  alertMonth: string; sourceUrl: string; demo: boolean;
}
export interface StripCheckResult { result: 'flagged' | 'no_match' | 'need_more'; matches: NsqRecord[]; monthsChecked: string[] }
```

### 7.3 Gemini proxy (`functions/api/ocr.ts`)
- Input: `{ imageBase64 (≤1600 px JPEG), mode: 'rx' | 'strip' }`.
- `rx` output: `{ lines: [{ text, strength?, form?, confidence }] }`. Prompt: *"You read Indian medical
  prescriptions. Return JSON only: {lines:[{text,strength,form}]}. Copy each medicine line exactly as written. Do
  not guess. If a line is illegible return text '?'. Do not add dosage advice."*
- `strip` output: `{ product, batchNo, manufacturer, mfgDate, expDate }` (each nullable). Prompt: *"Read the printed
  text on this medicine strip. Return JSON only. Copy exactly; return null for anything you cannot read. Do not
  judge quality or authenticity."*
- `temperature: 0`, `responseMimeType: application/json`. Model from env `GEMINI_MODEL` (a current Flash model),
  key from env `GEMINI_API_KEY` (Pages secret).
- Server: 7.5 s upstream budget with one retry on 429/500/503 (DECISIONS D10); reject images > 2 MB; no logging of image bodies.
- Client: 8 s timeout → on fail, go to manual entry / type-ahead. The app is fully usable without the proxy.
- **Never** send real patient prescriptions; use the synthetic demo slips and mock strips (§12.2).

### 7.4 Offline / PWA
- `vite-plugin-pwa` with `registerType: 'autoUpdate'`, precache app shell + font + `public/data/*.json`.
- `/api/*` is never precached (navigateFallback denylist). Live stock and signals are cached in localStorage;
  counter taps and signals made offline are queued and sent when back online.
- Test: load once → DevTools Offline → hard reload → full journey works except photo OCR (falls back) and live
  refresh (shows the cached time).

### 7.5 Live stock layer (`functions/api/stock.ts`)
- **Source:** each outlet keeps its own inventory sheet (Google Sheets) and gives **read access** ("anyone with the
  link can view"). The function reads it with the **Sheets API v4 `spreadsheets.values.get`** and an API key held in
  the Pages secret `SHEETS_API_KEY`. (Not "publish to web" CSV: Google refreshes published files only every few
  minutes, which breaks the live demo, and browsers can't fetch them directly because of CORS.)
- **Config:** env `STOCK_SHEETS` = JSON `[{ outletId, sheetId, range, dataSource: 'sample_sheet'|'live_sheet' }]`.
  Today all three are `sample_sheet` (D4, sheets we created). A real outlet = one more entry with `live_sheet`.
- **No name matching on the server:** sheet rows carry a **`medicine_id` from our product list**; the function maps it
  to a key with `_data/med_ids.json`. `stock_status` IN_STOCK / LOW → `in_stock`, OUT → `out_of_stock`, UNKNOWN →
  dropped; `checked_at` → `lastUpdatedAt`. Rows with an unknown id, bad status or missing `checked_at` are dropped and
  counted in the response (`dropped: n`). Several rows for one key at one outlet (different brands) → in stock if any is.
- **Output:** `{ fetchedAt, rows: StockRow[] (verificationSource 'outlet_sheet'), dropped, sources: [{outletId, dataSource, updatedAt}] }`
  merged with KV counter taps (`verificationSource 'counter_tap'`, `dataSource 'counter_mode'`).
- 3.5 s upstream timeout per sheet (sheets fetched in parallel), 30 s edge cache, partial results allowed;
  total failure → `204`, and the client keeps its cached/demo stock.
- Only stock fields are read. No patient data passes through this function.

### 7.6 Counter taps and patient signals (`functions/api/stock/tap.ts`, `functions/api/signal.ts`)
- Cloudflare **KV** namespace `DS_KV` (binding in `wrangler.toml`).
- `POST /api/stock/tap` `{outletId, key, status}` → stores `{…, ts: serverNow}` under `tap:<outletId>:<key>` (TTL 7 days).
  Demo PIN in env `COUNTER_PIN` to stop random writes (not real auth; labelled demo).
- `POST /api/signal` accepts **exactly** the five `PatientSignal` fields (rejects anything else); `GET /api/signal?days=7`
  returns aggregated counts by facility × key. Rate-limited per IP in memory; no IP stored.

---

## 8. Design system

The patient desk starts with the selected hospital and three actions: scan a prescription, search by name, or check a strip. Search and photo entry are both first-class paths. The NHS App [home menu](https://design-system.nhsapp.service.nhs.uk/ios/home-menu/) informed the use of short labels paired with icons. [Tata 1mg](https://www.1mg.com/) provides a reference for offering search and upload together.

| Role | Colour | Application |
|---|---|---|
| Ink | `#173844` | Headings, medicine names and body text |
| Teal | `#006c71` | Government tier, evidence with verified stock, interactive details |
| Deep teal | `#075466` | Primary actions and selected language |
| Amber | `#bd831b` | Estimated stock, demo labels and strip alerts, with dark text on pale amber |
| Red | `#a43e35` | Hard stops and reported-out states |
| Canvas | `#f2f7fa` | Cool background behind white cards |

- Use the cupped-hand and capsule mark in the masthead and installed app. The vector source is `public/favicon.svg`. Rebuild the PNG sizes with `python scripts/make_icons.py` after installing the project dependencies.
- Keep Hindi first and bundle Noto Sans Devanagari locally. Body text starts at 16 px. Counter slips use larger type for reading across a counter.
- Put navigation within thumb reach on phones. Use the masthead for navigation on larger displays. Patient forms use a centred reading column. Home and radar use the wider layout.
- Keep the cascade in order: government free, government low-cost, private. Keep source/date, demo labels, evidence sheets and hard stops beside the claims they qualify. Every status pairs colour with an icon or wording.
- Give interactive controls at least 48 px of height and visible keyboard focus. Limit animation to short interaction feedback and honour reduced-motion settings.
- Check both languages at 320 px, 360 px and desktop width. On a repeat visit offline, check the logo, home artwork, medicine search, plan and counter slip.

## 9. AI and Responsible AI (judging criterion — show it in-app on S8 and in the video)

| AI does | AI never does |
|---|---|
| Reads the prescription photo into text lines (Gemini vision) | Pick the medicine — the patient taps it (gate 1) |
| Reads the printed text on a strip photo (Gemini vision) | Say a strip is safe, genuine or fake — a deterministic lookup against CDSCO lists does the matching |
| Ranks name candidates (fuzzy matcher, deterministic) | Decide a substitution — pharmacist decides (gate 2) |
| Optional plain-Hindi explanation of what a salt is | Give dosage / diagnosis / treatment advice |
| | See any patient identity (no login, no name, photo not stored) |

- **Fail-safe defaults:** low confidence → fewer options, not guesses; unknown → "Show this to the pharmacist";
  live layer down → cached → demo, badge degrades on its own.
- **Determinism where it matters:** composition key, DNS hard stop, freshness, confidence engine, batch match —
  plain code with tests.
- **Explainable stock:** every badge has a "How do we know?" sheet listing the evidence (source, time, count).
- **Honest data:** every number has source + date; real / demo provenance from `meta.json`; Demo tags on screen;
  the S8 status table says what is implemented, what runs on demo data and what needs a real-world integration.
- **Privacy:** images go only to the OCR proxy, not stored or logged; signals are anonymous, five fields,
  facility-level; outlet sheets hold no patient data.
- **Bias/access:** Hindi first, offline, low-end phones, big buttons, icons.
- **Human oversight:** two human gates; the department radar is decision support, not automatic action.

---

## 10. Tests (Vitest, `src/**/*.test.ts`; all must be green before a PR merges)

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
| T10 | freshness 11.9 h counter_tap / outlet_sheet | VERIFIED |
| T11 | freshness 12.1 h | ESTIMATED |
| T12 | freshness 72.1 h; and patient_report at 1 h | UNKNOWN; ESTIMATED (never VERIFIED) |
| T13 | airplane mode cold boot (manual) | journey works with type-ahead and cached stock |
| T14 | OCR returns garbage / times out | type-ahead / manual-entry fallback, no crash |
| T15 | location denied | facility picker, distances from facility |
| T16 | medicine not in DB | "Show this to the pharmacist", no alternatives |
| T17 | null price | renders "Price not available", never ₹0 |
| T18 | private outlet is nearer and cheaper than JA | tier order still govt → JA → private |
| T19 | brand on prescription whose key is on the CHC free list | counter slip shows generic + strength + form + release |
| T20 | key listed only at DH, facility is PHC | `listed: false` at PHC |
| T21 | banned-word scan over `src/` and `strings.ts` | zero hits for the banned list |
| T22 | Not given on a govt line | line moves to re-plan; a signal is stored |
| T23 | name matcher: "Glycomet 5OO SR" (OCR zero→O) | top-3 contains the metformin 500 SR brand; score ≥0.45 |
| T24 | planner: 3 missing lines, one Kendra has 2 `recently_in` | that Kendra is stop 1 |
| T25 | outlet sheet `in_stock` 3 h ago, no taps | `recently_in`, VERIFIED, word "Available" |
| T26 | sheet `in_stock` 40 h ago + 2 patient `not_given` today | `recently_out`, ESTIMATED |
| T27 | one patient tap only, 1 h ago | outlook as tapped, ESTIMATED (never VERIFIED) |
| T28 | no evidence / all older than 72 h | `unknown`, UNKNOWN, "Stock not known" |
| T29 | equal in and out weight | `mixed`, never "Available" |
| T30 | a stored / posted signal | has exactly `{facilityId, key, status, ts, source}`; server rejects extra fields |
| T31 | strip: batch + product match an NSQ row | `flagged` with that row |
| T32 | strip: batch matches but product and maker both differ | `no_match` (batch alone never flags) |
| T33 | strip: batch only | `need_more` |
| T34 | strip result copy | never contains "fake", "genuine", "safe"; no-match copy contains "not a guarantee" |
| T35 | stock merge: live sheet row + older demo row for same outlet/key | live row is primary; both counted as evidence |
| T36 | `/api/stock` with an unknown `medicine_id` row | row dropped, `dropped` = 1, other rows returned |

---

## 11. 24-hour timeline (H0 = official start; adjust to the real start time)

Issue numbers refer to `docs/ISSUES.md`. Independent tracks run in parallel; nothing in a later track blocks MVP-1.

| Time | Manoj | Jagriti | Checkpoint |
|---|---|---|---|
| H0–H1 | #34 organisers/decisions · #1 bootstrap · #2 types | #4 i18n · read PLAN v2 | Both can `npm run dev` |
| H1–H4 | #6 key · #7 freshness/geo · #8 bundle · #30 demo meds (with J) | #3 UI primitives · #5 store · #15 S1 · #36 sheet format | Core tests green; bundle loads |
| H4–H8 | #9 matcher · #10 free lists · #11 govtFree · #12 cascade · #19 signals | #16 S3 · #17 S4 (mock → real) | **MVP-1: type-ahead → plan works end to end** |
| H8–H11 | #13 outlets · #14 demo data · #39 confidence engine · #20 planner | #18 S5 · #21 S6 · #40 StockBadge v2 | **MVP-2: full journey offline with badges** |
| H11–H12 | rest (stagger) | | |
| H12–H15 | #25 deploy · #37 `/api/stock` · #38 live client · #41 signals sync | #33 counter mode · #27 radar (live) · #36 sample sheets live | **Trust layer live on a real phone** |
| H15–H18 | #23 OCR proxy · #24 S2 · #42 NSQ parse · #43 strip core · #28 validator | #44 S11 strip · #26 About + status table · #22 S7 · #47 demo strips | **FEATURE FREEZE at H18** |
| H18–H21 | #45 strip OCR (cut first if late) · #29 NHSRC · #35 bug bash | #46 usability check · #35 bug bash · #32 deck | **CODE FREEZE at H21** — only crash fixes after |
| H21–H23 | Record demo flows; backup video | #31 video edit | Video exported |
| H23–H24 | Submit; rehearse Q&A | Submit; rehearse | Submitted with 30 min buffer |

Rules: merge to `main` at least every 2 hours; `main` must always build and run the demo path. If something is
infeasible, write the **specific blocker and the best alternative** in the issue and in `docs/DECISIONS.md` — do not
silently drop it. Cut order if time runs out: #45 strip OCR → #29 NHSRC → `/api/explain` → live radar polling
(falls back to this-device signals). Never cut a safety rule or a demo label.

---

## 12. Demo and video

### 12.1 Judging criteria → what we show
| Criterion | Evidence in demo |
|---|---|
| Working solution | live phones, real URL, airplane mode, two-phone live update |
| Technical architecture | 20-s diagram (§7) + "safety logic is code with tests" + test run screenshot |
| Innovation | government-first cascade + counter slip + outlet-sheet stock + confidence engine + Got it / Not given → live radar + strip check |
| Outcome / impact | saving per trip; unmet demand made visible; quality check at the counter |
| Scalability | static PWA + CDN, one bundle per district, any outlet onboards by sharing a sheet it already keeps; DVDMS path (§14) |
| Responsible AI | S8 panel + status table, two human gates, hard stop, "How do we know?", demo labels |

### 12.2 Demo prescription and strips (synthetic, made by us)
Facility: **Balrampur Hospital (DH)**, which has a real Jan Aushadhi Kendra on campus (PMBJK03980). The generated states
are in `data/demo/demo_cases.json` (`make_demo_data.py`); all keys exist in the bundle (verify again in #28):
1. **Glycomet 500 SR** → SR≠IR catch: NLEM lists metformin 500 **IR**, not SR → "Not on the free list"; only SR
   alternatives (JA metformin 500 prolonged release, campus Kendra "Available").
2. **Amlopres 5** → listed free (NLEM P) → counter slip; facility counter "Available".
3. **Telma 40** → listed free, counter "Reported out" → **Not given** → campus Kendra with saving; this is also the radar
   hotspot at Balrampur, so the count rises on the second device.
4. **Lipvas 10** (atorvastatin 10) → listed free, counter "Mixed reports" (old "out" + patients got it today); campus
   Kendra out → nearby Kendra "Possibly available"; a counter tap on phone B → "Refresh stock" → "Available · from the
   counter, just now".
5. **Thyronorm 50 mcg** → do-not-substitute → **hard stop** banner, no alternatives.
6. (optional) a pantoprazole 40 **tablet** brand → not on NLEM (only the injection is) → straight to Jan Aushadhi.
- **Strips:** one mock strip whose batch is a D6 demo NSQ entry (→ amber "pause" card), one that is not on any list
  (→ "not a guarantee" card).
- **Sheet edit:** change `qty_on_hand` to 0 in the sample Kendra sheet → "Refresh stock" → badge changes.

### 12.3 Video script (≈4–5 min) — owner Jagriti, Manoj records
1. 0:00–0:30 Problem: CAG numbers, the patient leaving the free counter for the private shop.
2. 0:30–0:50 Idea: government-free first, one trip, honest stock, a signal back to the department.
3. 0:50–2:30 Live phone: photo → confirm (gate 1) → plan → counter slip → Not given → re-plan → summary.
   Show hard stop and SR≠IR. Airplane mode → repeat with type-ahead.
4. 2:30–3:15 Trust layer: sheet edit and counter tap change the badge; "How do we know?"; radar updates live.
5. 3:15–3:40 Strip check (flagged + no match).
6. 3:40–4:15 Responsible AI panel + "what's real" table + architecture + tests.
7. 4:15–4:45 Scale path (§14) + team.

---

## 13. Risks and fallbacks

| Risk | Fallback |
|---|---|
| Gemini key/quota/network fails at venue | type-ahead / manual entry is the primary path; OCR is a bonus; pre-recorded OCR clip |
| Venue Wi-Fi down | phone hotspot; app works offline after first load; local `npm run preview` on laptop |
| Google Sheets API quota / key issue | `/api/stock` returns 204 → cached/demo stock; counter taps (KV) still show live updates; pre-recorded sheet clip |
| KV unavailable | counter taps and signals stay local on the device; radar shows this device + seed |
| Bundle too large/slow on phone | drop brand aliases, keep keyed products only; lazy-load names index |
| NHSRC / CDSCO PDF parsing is slow | NLEM levels are enough for free lists; NSQ ships parsed months + demo entries, months shown on S11 |
| Demo medicine missing from data | choose another from `compositions.json` with `has_jan_aushadhi && has_nlem` |
| Merge conflicts | file ownership (CLAUDE.md §5); small PRs; `types.ts` changes in their own PR |
| A judge asks "is the stock real?" | "The pipe is real and running; the numbers are demo data, labelled on screen. An outlet goes live by sharing the sheet it already keeps — no app change." |
| A judge asks "is substitution safe?" | exact key + DNS hard stop + pharmacist gate; we never say 'equivalent' |
| A judge asks "can the strip check prove a medicine is genuine?" | "No — it checks CDSCO's published lists for the months shown, and says so." |

---

## 14. Scale path (for the pitch)
1. **Outlet onboarding = share a sheet:** any Kendra / DDC / store shares the inventory sheet it already keeps →
   one config line → its badges show its own timestamps.
2. **District rollout:** same static app, one data bundle per district.
3. **DVDMS / UP eAushadhi read-only feed** of facility store stock → the government tier gets VERIFIED stock.
4. **Counter mode** at DDCs and Kendras: one tap per medicine per day, with real staff logins.
5. **Shortage radar** feeding UPMSCL indent planning; daily digest to district drug warehouses.
6. **CDSCO / state NSQ feed** parsed monthly and automatically.
7. **Pharmacist-verified composition data** (replace `demo_unverified`), and UP's official EDL when published.

### 14.1 Pitch deck fixes (owner Jagriti, #32)
- "2017 CAG" → **CAG Report No. 2 of 2019** and **Report No. 8 of 2024**.
- NSQ count: use the latest CDSCO monthly alert count (cite the month), or drop it.
- Update the stale FSDA date. Replace any unverified statistic with figures from §1 only.
- Add: "dispensing is not recorded in DVDMS" and "no grievance mechanism for free drugs" (CAG).
- Replace "pharmacist confirms every swap" with "we show the same composition; the pharmacist decides".
- Remove the unverified getjanmeds reference. Order: **government free first**, then JA, then private last.
- Stock slides (S6/S7): "each outlet shares its own stock sheet, read live; counter and patient taps sharpen it;
  today this is demo data — the pipe is built". Strip slide (S8): "checked against CDSCO lists for <months>; not a
  guarantee". Radar slide (S9): "live patient signals + demo history".

---

## 15. Open questions
1. ~~Dummy data allowed?~~ **Yes** (mentors, 8 Dec 2026 — D2).
2. Is pre-written code allowed (we have the bootstrap ready)? Final deliverables: live demo, video length, slide count, repo link?
3. Gemini API key and Google Sheets API key (free tier) — held by Manoj as Pages secrets.
4. Add more salts (now 58)? Only after the demo medicines are covered.
5. Dots or words for confidence? **Words + badge** (Jagriti's recommendation); the 1–5 strength appears only in "How do we know?".

---

## 16. What's real — status model (rendered on S8 from `meta.json`, and stated in the pitch)

| Feature | Logic | Data today | Needs for real-world use |
|---|---|---|---|
| Prescription OCR | **Implemented** (Gemini, human gate) | Synthetic demo slips | — |
| Composition match, hard stop, SR≠IR | **Implemented** + tests | Real public lists, `demo_unverified` (not pharmacist-checked) | Pharmacist verification of compositions |
| Free list by facility level | **Implemented** | **Real** national lists (NLEM, NHSRC, AAM) | UP's own EDL (not public) |
| Jan Aushadhi products, prices, Kendras | **Implemented** | **Real** (PMBI) | — |
| Private ceiling prices | **Implemented** | **Real** NPPA (dated) | Current NPPA feed |
| Stock from outlet sheets | **Implemented** (`/api/stock`, Sheets API) | **Demo** sample sheets | An outlet sharing its sheet |
| Counter mode | **Implemented** (KV) | **Demo** taps | Staff logins |
| Confidence engine | **Implemented** + tests | Demo evidence | Real sheets / taps |
| Shortage radar | **Implemented** (live KV) | Live demo taps + **demo** 14-day history | Department adoption |
| Strip check | **Implemented** + tests | **Real** CDSCO months parsed + 2 **demo** entries | Monthly CDSCO feed |
| Government DDC stock | **Implemented** | **Demo** | DVDMS feed or counter mode |
