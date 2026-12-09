# Slide draft — official 7-slide template

> **Superseded 9 Dec, 06:00:** the final deck is `Dawa_Setu_PPT.pptx` (built from the official template;
> strip check, live stock pipe and cross-phone radar are now built). The status table below is the 02:00 snapshot.

> Working notes for Jagriti and Manoj. Not for submission as-is: paste the **On the slide** text into
> `AI_Kaushal_Hackathon_Template.pptx`. Do not add or remove slides; delete the dark GUIDE panels.
> The template's own slide titles win — the numbering below is a guess; remap if it differs.
>
> **Rules for every slide:** only figures from `docs/PLAN.md` §1; every number names its source;
> nothing marked "planned" below is shown as working; no banned words (CLAUDE.md §2).

Judging weights: working demo 20% · AI use + tech 20% · outcome 20% · innovation 15% · scalability 15% ·
responsible AI 10%.

Owner split (Manoj's message): **Jagriti writes 1, 2, 3, 6. Manoj sends 4, 5, 7.** For 4, 5 and 7 this file
only lists what must and must not be claimed, so his text stays consistent with the build.

---

## Status at 02:00, 9 Dec — confirm at 9:00 before anything is claimed

| Feature | Status now | Can the slide say "works"? |
|---|---|---|
| Composition match, SR≠IR, do-not-substitute hard stop | Built + tested | Yes |
| Free list by facility level (NLEM / NHSRC / AAM) | Built + tested | Yes |
| Government → Jan Aushadhi → private cascade | Built + tested | Yes |
| Fuzzy name matcher | Built + tested | Yes |
| Confidence engine (stock badge) | Built + tested, on demo evidence | Yes, "on demo stock" |
| Screens S1, S3–S7, Radar, About | Built | Yes, once deployed and checked on a phone |
| Got it / Not given → anonymous signal → radar | Built (this device only) | Yes, "on one device" |
| Prescription photo OCR (Gemini) | Built and merged (#63); **live site answers 503 until `GEMINI_API_KEY` is set** | Only if it works on the live URL at 9:00 |
| Live URL (#25) | **Live: https://dawa-setu.pages.dev** — an integration build of all open PRs, not yet `main` | Yes — redeploy from `main` after the merges |
| Outlet stock sheets via Google Sheets API | **Not built** | No — say "next" |
| Live radar across phones (`/api/signal`) | **Not built** | No — say "next" |
| Counter mode for pharmacists (#33) | Built (PR #69, #70): demo PIN, taps stored in Cloudflare KV, visible on other phones after Refresh | Yes, as "demo counter mode" |
| Strip check against CDSCO NSQ lists (#44) | **Skipped** | No — say "next" |

PLAN §16 marks some of the "Not built" rows as Implemented. Go by this table, not §16.

---

## Slide 1 — Title  *(Jagriti)*

**On the slide**

> **Dawa Setu · दवा सेतु**
> Free government medicine first. One trip. A timestamp instead of a fake "in stock" dot.
>
> AI Kaushal Hackathon 2026 · Affordable Medicine Discovery · Government of Uttar Pradesh
> Manoj Kharkar · Jagriti Pandey
>
> *Built 8–9 Dec 2026. The public data it uses (national medicine lists, Jan Aushadhi prices, Kendra
> locations) was collected before the event; all code was written during it.*

**Why:** the last line answers the organisers' rule on pre-built work before a judge asks. Keep it.

> Note: the tagline's "fake" is pitch copy on a slide, not app UI text, so the banned-word rule does not
> apply. If you would rather avoid the word entirely: *"…a timestamp, not a guess."*

---

## Slide 2 — The problem  *(Jagriti)*

**On the slide**

> **UP already pays for free medicine. Patients still buy it outside.**
>
> - **60%** of outpatients surveyed at two medical colleges did not get all their prescribed medicines.
> - In **Lucknow's 6 PHCs, 7–10 of 20** sampled drugs were never available.
> - What the counter gives a patient is **not recorded** anywhere digital — so nobody learns it ran out.
> - UP has **no grievance route** for a free medicine that was not given.
>
> When the counter runs out, the patient walks to the nearest private shop and pays the brand price.
>
> *Sources: CAG Report No. 8 of 2024 (UP); CAG Report No. 2 of 2019, §7.3–7.4.*

**Why these four:** each is in the verified table (PLAN §1), and together they set up all three halves of
the product: the patient's loss, the missing record, and the missing feedback loop. Do **not** use the old
deck's 71% / "2017 CAG" / "287 NSQ" figures.

---

## Slide 3 — What Dawa Setu does  *(Jagriti)*

**On the slide**

> **For every medicine on the prescription, in a fixed order:**
>
> **① Government free** — Is this exact composition on the free list for *this* hospital's level?
>    If the doctor wrote a brand, which generic should the patient ask for at the counter?
> **② Jan Aushadhi** — If the counter didn't give it: the same composition at the on-campus Kendra or the
>    nearest ones, with price and distance.
> **③ Private** — only as the last resort.
>
> The patient taps **Got it / Not given**. The app re-plans only what is missing — and every
> "Not given" becomes an anonymous signal on the **department's shortage radar**.
>
> Hindi first · works offline · no login · anonymous

**Demo prescription to name on the slide or in the video** (all at Balrampur Hospital, a District Hospital):

| Prescribed | What the app shows |
|---|---|
| Glycomet 500 **SR** | Not on the free list (NLEM lists the plain tablet, not SR). Offers **only SR** alternatives — the SR≠IR catch. |
| Amlopres 5 | Listed as free at DH level → counter slip "Amlodipine 5 mg · tablet · IR". |
| Telma 40 | Listed as free, counter reported out → **Not given** → on-campus Jan Aushadhi Kendra; shows on the radar. |
| Lipvas 10 | Listed as free; stock badge shows how fresh the report is, with its source. |
| Thyronorm 50 mcg | **Hard stop**: "Do not change this medicine without your doctor's advice". No alternatives at all. |

---

## Slide 4 — Architecture + 3 AI features  *(Manoj sends — checklist)*

**Must include**
- Phone PWA (React) → `src/core` pure TypeScript logic → precached data bundle. Works offline.
- Gemini runs **server-side** behind a Cloudflare Pages Function; the key never reaches the phone.
- The safety logic is **deterministic code with tests**, not the model. Say the test count from
  `npm run test` at 9:00 (147 at 01:30).

**Candidate AI features — keep only ones that work at 9:00**
1. Prescription photo → medicine lines (Gemini vision), confirmed by the patient. *Only if #23 works.*
2. Fuzzy name matcher that tolerates OCR errors ("Glycomet 5OO SR" still finds it), ranked shortlist,
   never auto-selected.
3. Confidence engine: weighs store sheet, counter and patient reports by age into one plain-word badge.

**Must not claim**
- The model decides a substitution (it never does — exact composition keys do).
- Live stock from outlet sheets, live cross-phone radar, strip check — not built.

---

## Slide 5 — Scalability  *(Manoj sends — checklist)*

**Must include**
- Static PWA + CDN: no per-user server cost; one data bundle per district.
- The stock pipe is designed for each outlet to share the sheet it already keeps — **say it is designed,
  not running**, and that no outlet has shared one yet.
- Next integrations: DVDMS / eAushadhi read-only stock; the radar feeding UPMSCL indent planning.

**Must not claim**
- Any live outlet feed, any department adoption, any pilot result.

---

## Slide 6 — Outcome + Responsible AI  *(Jagriti)*

**On the slide**

> **What one prescription saves** — our demo prescription, 10 tablets of each substitutable medicine:
>
> | | Branded | Jan Aushadhi |
> |---|---|---|
> | Glycomet 500 SR | ₹23.86 | ₹10.79 |
> | Amlopres 5 | ₹32.37 | ₹5.68 |
> | Telma 40 | ₹81.98 | ₹12.38 |
> | Lipvas 10 | ₹68.20 | ₹9.08 |
> | **Total** | **₹206.41** | **₹37.93 — about 82% less** |
>
> And 3 of the 4 are **listed as free** at a District Hospital — the first thing the app tells the patient.
>
> *Branded: online listed prices (1mg dataset, undated, unverified). Jan Aushadhi: PMBI MRP, 5 Dec 2026.*
>
> **For the department:** the first record of what was *prescribed but not given*, by facility and
> medicine — data CAG says the system does not have today.
>
> **Responsible AI, built in**
> - AI reads; **rules decide**. A swap needs a byte-identical composition — strength, form and release.
> - **Two human gates**: the patient taps their medicine; the pharmacist decides any swap.
> - **Hard stop** on 8 do-not-substitute medicines.
> - Every stock claim shows **its age and source**; demo data is labelled "Demo" on screen.
> - **No login, no name, no phone.** A tap sends only facility, composition, status and time.

**Notes**
- The 10-tablet basis is a pack size, not a dose — we give no dosing advice, so do not rephrase it as
  "a month's supply".
- Levothyroxine (Thyronorm) is left out of the table on purpose: it is hard-stopped, so the app offers
  no cheaper switch. Say so if asked — it shows the safety rule winning over the saving.
- The ₹0 for listed-free medicines is **not** shown as a saving: "listed as free" is not a promise
  the counter will have it (CLAUDE.md §2).

---

## Slide 7 — Limitations + next steps  *(Manoj sends — checklist)*

**Must include (honest, and it scores on Responsible AI)**
- Medicine data is built from public lists and is **not pharmacist-verified**.
- Free lists are **national** (NLEM / NHSRC); UP's own list is not public and may differ.
- **All stock and the radar history are demo data**; no outlet has shared a live sheet yet.
- Branded prices come from an undated online dataset.
- Not built yet: outlet sheet feed, cross-phone radar, strip check — list them as next.

**Next steps**
- One-district pilot: one hospital dispensary + its campus Kendra sharing their stock sheets.
- Pharmacist verification of compositions; UP's own EDL when published.
- Read-only DVDMS stock feed; radar into UPMSCL indent planning.

---

## Video (3–5 min) — order that matches the judging weights

1. **0:00–0:30** Problem (slide 2 figures).
2. **0:30–2:30 Demo — the 20% "working end to end" criterion.** Balrampur → the 5 medicines → plan →
   counter slip → Telma **Not given** → re-plan to the campus Kendra → summary → radar shows the tap.
   Show the SR≠IR catch and the Thyronorm hard stop on screen. Turn on airplane mode once.
3. **2:30–3:15** Architecture + AI (slide 4).
4. **3:15–4:00** Responsible AI: open the About screen (`#about`) and read the "AI never does" list.
5. **4:00–4:30** Outcome + scalability + limitations.
