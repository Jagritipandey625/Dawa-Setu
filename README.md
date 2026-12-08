# Dawa Setu

**Free government medicine first — one trip — and an honest timestamp instead of a fake "in stock" dot.**

A Hindi-first, offline-capable phone web app for patients at Uttar Pradesh government hospitals.
Built for the **AI Kaushal Hackathon 2026** (Affordable Medicine Discovery, Govt. of UP).

For each medicine on a prescription, Dawa Setu shows:
1. **Is it on the free government list** for this hospital's level? Which generic to ask for at the free counter.
2. **If the counter didn't give it** → government low-cost options (on-campus HRF / Jan Aushadhi), with price and nearest Kendra.
3. **Private pharmacy only last**, with the legal maximum price.

The patient taps **Got it / Not given**. The app re-plans only the missing medicines in the fewest stops, and
each tap becomes an anonymous signal on a live department shortage radar.

**Trust layer:** stock is read from each outlet's own inventory sheet, sharpened by counter and patient taps, and
shown as one plain badge with its timestamp and a "How do we know?" explainer. A strip check looks a batch up in
CDSCO's "Not of Standard Quality" lists.

> ⚠️ Hackathon prototype. Medicine data is **demo_unverified** (built from public lists, not pharmacist-checked).
> Stock, outlet sheets, counter taps and radar history are **realistic demo data**, labelled "Demo" in the app —
> the integrations are built, no outlet has shared a live feed yet. See "What's real" in the app (About) and
> `docs/PLAN.md` §16. Not medical advice.

## Docs
- [`CLAUDE.md`](CLAUDE.md) — rules and context (read first; used by Claude Code)
- [`docs/PLAN.md`](docs/PLAN.md) — full product + technical plan
- [`docs/ISSUES.md`](docs/ISSUES.md) — work breakdown (GitHub issues)
- [`docs/DECISIONS.md`](docs/DECISIONS.md) — decisions log
- [`docs/RESEARCH_GOVT_FREE_MEDICINE.md`](docs/RESEARCH_GOVT_FREE_MEDICINE.md) — how the free-medicine system works today, with sources

## Run locally
```bash
git clone https://github.com/Jagritipandey625/Dawa-Setu.git
cd Dawa-Setu
git config core.hooksPath .githooks       # blocks AI co-author trailers in commit messages
npm install --cache ./.npm-cache
npm run dev
npm run test
```

## Team
Manoj Kharkar · Jagriti Pandey

## Data sources
NLEM 2022 · NHSRC facility-wise EDL / AAM EML · PMBI Jan Aushadhi product & MRP list and Kendra locator ·
NPPA ceiling prices · CDSCO NSQ alerts · OpenStreetMap · CAG Reports No. 2 of 2019 and No. 8 of 2024. Details and dates in-app (About) and in `data/INGESTION_LOG.md`.
