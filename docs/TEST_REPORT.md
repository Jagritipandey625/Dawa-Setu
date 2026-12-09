# Test report — final QA (#35, #46, #30)

**Date:** 9 Dec 2026, 05:15–05:45 IST · **Build tested:** production https://dawa-setu.pages.dev (main `ae19f3d`);
fixes checked on a local production build (`npm run build` + `vite preview`).
**How:** headless Chrome driven over the DevTools protocol (two separate profiles = two "phones"), mobile emulation
at 320 px and 360 px, Hindi (default) and English. Screenshots are in `tmp/shots/` (not committed); names below.

## What was run

| Check | Command / method |
|---|---|
| Unit tests (T1–T12, T18–T36) | `npx vitest run` → **33 files, 282 tests passed** |
| Data rules | `python scripts/data/validate_bundle.py` → **OK** (10 rules; 0.97 MB gz; only R3/R4 "date unknown" warnings) |
| Types / lint / build | `npx tsc -b --force` clean · `npx oxlint src functions` 6 warnings, all pre-existing · `npm run build` OK |
| Usability pass (#46) | every route × 320/360 px × hi/en: overflow, tap targets < 48 px, text < 16 px, untranslated English |
| Two-device (#35) | counter tap → Refresh stock; patient Not given → radar; offline cold start |
| Demo path (#30) | demo prescription → plan, checked against `data/demo/demo_cases.json` |

## Results

| # | Test | Result | Evidence |
|---|---|---|---|
| T13 | Offline cold boot (service worker, 28 precached entries) → home, type-ahead "Telma 40", plan; photo offline → "Couldn't read the photo" fallback | **PASS** (headless) | `offline-plan` |
| T14 | OCR garbage: non-prescription image → "Couldn't read the photo — type the name" in 4.2 s, type-ahead shown, no crash. Strip screen: same → "Couldn't read the photo — type the details", 3 manual fields | **PASS** | `t14-ocr-garbage`, `t14-strip-garbage` |
| T15 | Location denied | **PASS by design** — the app never asks for location (no geolocation call in `src/screens`); all distances are from the chosen facility | `360-en-replan` |
| T16 | Unknown name "Qwzxv Forte 999" → "No medicine found by that name", nothing offered | **PASS** (Tier-0 "show the pharmacist" is unit-tested, T9) | `t16-unknown-name` |
| T17 | Null price → "Price not available" (4× on the demo plan), never ₹0 | **PASS** | `facts-plan` |
| #35 | Counter mode: phone B (PIN, Balrampur) taps **Out** on Amlodipine 5 mg → phone A taps **Refresh stock** → badge changes | **PARTIAL** — sync works (A went from "Available · 2 h ago, from the counter" to a new badge "From the counter, just now"), but the word is **"Mixed reports — ask first"**, not "Reported out" (phone B's counter list does say "Reported out · just now"). See issue L1 | `twodev-A-plan-before`, `twodev-B-counter-out`, `twodev-A-plan-after-out` |
| #35 | Patient signal: phone A taps **Not given** on Telma 40 (listed free) → Next; phone B on `#radar` | **PASS** — Balrampur / Telmisartan 40 went 22 → 23 "not given" within **60 s** (one poll) | `twodev-B-radar-before`, `twodev-B-radar-after` |
| #35 | Restore demo state: counter **In stock** taps | **PASS, then degraded** — right after the taps a fresh phone showed "Available · just now, from the counter"; ~10 min later a newer patient tap (not ours) made it "Possibly available · 2 min ago" with "From the counter, 4 min ago". See L2 | `twodev-C-fresh-plan` |
| #35 | Strip A / strip B (manual entry) | **PASS** — demo NSQ row → "Pause and ask the pharmacist"; other batch → "…This is not a guarantee." | `320-en-strip-flagged`, `320-en-strip-nomatch` |
| #35 | Sample prescription photo (live Gemini) | **PASS** — all 5 lines read with top-3 shortlists in 1.7–3.7 s (the Gemini key **is** set in production now) | `360-en-confirm-sample` |
| #46 | Horizontal overflow, all routes, 320/360, hi/en | **PASS after fix** — `#about` overflowed (layout 350–373 px) because of a long source name; fixed | `fix-320-en-about`, `fix-320-hi-about` |
| #46 | Tap targets ≥ 48 px | **PASS after fix** — S3 "हटाएँ" (Remove) was 46 × 48 px; now 51 × 48 | `360-hi-confirm-chosen` |
| #46 | Text ≥ 16 px | **PASS for body text** — remaining text below 16 px is secondary (14.9 px captions, 12.75 px About tags), listed in L5 | — |
| #46 | Untranslated English in Hindi mode | **PASS** — only data stays English: medicine, source and outlet names, `tablet · IR` tokens (see L7) | `*-hi-*` shots |
| #46 | Strip flagged card shows "Demo" twice | **FIXED** — now once (inside the source chip) | `fix-320-en-strip-flagged` |
| #30 | Amlopres 5 → "Listed as free (DH level)", counter slip "Ask for this at the free counter: Amlodipine Besilate · 5 mg · tablet · IR", counter "Available" | **PASS** | `facts-plan`, `facts-slip` |
| #30 | Glycomet 500 SR → "Not on the free list"; only SR alternatives (JA "Metformin Hydrochloride Prolonged release Tablets IP 500 mg"); no IR shown | **PASS** | `facts-plan` |
| #30 | Thyronorm 50 mcg → red hard stop "Do not change this medicine without your doctor's advice", no alternatives | **PASS** | `facts-plan` |
| #30 | Pantoprazole 40 tablet (DR) | **PARTIAL** — typing "Pantoprazole 40" shows the injection and two capsule FDCs in the top 3, not the DR tablet; the full name "Pantoprazole Gastro Resistant Tablets IP 40 mg" is in the bundle (JA `p_0044`). See L8 | — |
| T21 | Banned-word scan | **PASS** (in vitest) | — |

Usability screenshots: `{320,360}-{en,hi}-{home, capture, confirm-empty, confirm-demo, confirm-chosen, plan, slip,
slip-answered, replan, summary, confirm-sample, radar, about, strip, counter}`.

## Fixed in this branch (`test/35-qa`)

| Commit | Fix |
|---|---|
| `deead27` | S11 flagged strip card: "Demo" tag shown once (the source chip already carries it) |
| `775a251` | `SourceChip` wraps long source names (`max-w-full flex-wrap`, label `overflow-wrap:anywhere`) → `#about` no longer overflows at 320/360 px |
| `aec0521` | S3 "Remove" button `min-w-12` (48 px); S2 photo privacy note 14.9 → 17 px |
| `dbc0263` | S4/S6 outlet names: English name in English mode (it showed the Devanagari name in both languages) |

## Issues left (not fixed — need a decision or touch core logic)

- **L1 (demo script):** one counter **Out** tap after an "in" counter tap 2 h earlier gives "Mixed reports — ask first" on
  the patient plan, while the counter list shows "Reported out". Either expect "Mixed" in the demo script, or check that
  the counter list and the patient plan use the same evidence (`stockMerge` / `stockScore`).
- **L2 (affects the live demo):** the badge follows the **newest** piece of evidence. A patient "Got it" tap a few
  minutes after a counter "In stock" tap turns "Available · from the counter" into "Possibly available · N min ago"
  (patient = ESTIMATED), even though a VERIFIED counter check is minutes old. Seen twice: on phone A after its own Got it
  (stayed "Possibly available" after three newer counter taps — so the local tap may also be preferred over newer
  server taps), and on a fresh phone after someone else's patient tap. Before the demo, make a counter "In stock" tap
  for Amlopres **after** the last patient tap, or decide in `stockScore` whether a patient tap may lower a fresh
  counter check.
- **L3:** the plan screen is ~16,000 px tall at 320 px for the 5-line demo prescription (every tier lists several
  outlets). Long one-handed scroll; consider collapsing tiers ② / ③ until "Not given".
- **L4:** in Hindi mode every Jan Aushadhi Kendra is titled "जन औषधि केंद्र" (generic `nameHi`), so the stops differ only
  by distance; show the address or the Kendra code under the name.
- **L5:** secondary text under 16 px: demo ribbon, composition line under candidate names (S3; the patient uses it to
  choose — consider `text-base`), source chips, distances, radar meta lines, counter PIN hint (14.9 px); About
  "Real / Demo / Built from real data" tags (12.75 px).
- **L6:** "Back" buttons on S2/S3 use the refresh icon, and at 320 px it sits on its own line above the label (cosmetic).
- **L7:** `CompositionLine` shows form / release in English (`tablet · IR`) in Hindi mode.
- **L8:** pantoprazole 40 DR tablet is not in the top 3 for "Pantoprazole 40"; add it on the demo prescription with
  its full name or add a short alias.
- **Production data touched by these tests (all demo counter / patient data):** Amlopres 5 at Balrampur — Out, In, then
  3× In (was "Available · just now" right after; see L2); **by mistake** one Out + one In on
  Amlodipine **2.5 mg** at Balrampur (was "Possibly available · 2 d ago", now "Available" until the tap ages);
  patient taps: Telma 40 not_given, Amlopres 5 got.

## Still needs a real person

1. **Real Android phone:** install the PWA from Chrome, open once online, then airplane mode → cold start → type-ahead
   journey and plan (T13 on hardware; headless Chrome passed).
2. **First-time Hindi-speaking user** (#46): main journey, reading a stock badge + "How do we know?", a strip check —
   one hand, observe silently, note hesitations. Automated checks cannot judge wording or comprehension.
3. **Two real phones on mobile data:** counter tap on phone B → Refresh stock on phone A; Not given on A → radar on B
   (~60 s poll); verify the live demo rehearsal end to end with the printed strips.
