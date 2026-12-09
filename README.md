<div align="center">

<img src="public/favicon.svg" width="88" alt="Dawa Setu logo">

# Dawa Setu

### Free government medicine first. One trip. A timestamp, not a guess.

A Hindi-first, offline-capable phone web app for patients at **Uttar Pradesh government hospitals**.<br>
Built for the **AI Kaushal Hackathon 2026**, use case *Affordable Medicine Discovery* (Government of UP).

[![Live demo](https://img.shields.io/badge/Live_demo-dawa--setu.pages.dev-075466?style=for-the-badge&logo=googlechrome&logoColor=white)](https://dawa-setu.pages.dev)
[![Tests](https://img.shields.io/badge/tests-285_passing-2ea44f?style=for-the-badge&logo=vitest&logoColor=white)](#-run-locally)
[![Offline](https://img.shields.io/badge/works-offline-0E8C7F?style=for-the-badge&logo=pwa&logoColor=white)](#-tech-stack)

</div>

---

## 📱 Screenshots

<p align="center">
  <img src="docs/screenshots/home.jpg" width="300" alt="Patient desk: scan a prescription, search by name or check a strip">
  &nbsp;&nbsp;&nbsp;
  <img src="docs/screenshots/plan.jpg" width="300" alt="Medicine plan: listed as free at the District Hospital, with source, date and a timestamped stock badge">
</p>
<p align="center"><sub><b>Left:</b> patient desk. <b>Right:</b> plan for one medicine: the generic to ask for, "listed as free" with its source and date, and a stock badge with its age and a "How do we know?" explainer.</sub></p>

## 🩺 The problem

UP already pays for free medicine. When the counter runs out, the patient walks to the nearest private shop and pays
the brand price, and nobody in the system learns the counter ran out. CAG Report No. 8 of 2024 found **60% of
outpatients** at two medical colleges did not get all prescribed medicines.

## 💡 What Dawa Setu does

For every medicine on a prescription, in a fixed order:

| | Tier | What the patient sees |
|---|---|---|
| 1️⃣ | 🏥 **Government free** | Is this exact composition on the free list for this hospital's level? Which generic to ask for at the free counter |
| 2️⃣ | 💊 **Government low-cost** | On-campus HRF / Jan Aushadhi Kendra, then the nearest Kendras: price, saving, distance |
| 3️⃣ | 🏪 **Private, last** | Only as the last resort, with the legal maximum price |

- ✋ **Got it / Not given** per medicine; the app **re-plans only what is missing** in the fewest stops.
- 📡 Every "Not given" becomes an anonymous signal on a **live department shortage radar**.
- 🕒 **Trust layer:** stock from outlet sheets, pharmacist counter taps and patient taps becomes one plain badge with
  its **timestamp and source**.
- 🔍 **Strip check:** a batch number is looked up in **875 real CDSCO "Not of Standard Quality"** entries.
- 🌐 **Hindi first**, works **offline**, **no login**.

## 🤖 AI, with humans in the loop

> **AI reads. Rules decide. People confirm.**

| Step | Who does it |
|---|---|
| 📷 Prescription / strip photo → text | **Gemini Vision** (server side, key never reaches the phone, 8 s timeout → typing) |
| 🔤 Name → top-3 shortlist | Fuzzy matcher; **the patient taps the right one**, never auto-picked |
| ⚖️ Alternatives | Only if the **composition key is byte-identical** (salt, strength, form, release) |
| 🛑 8 do-not-substitute medicines | **Hard stop**, no alternatives at all |
| 🧑‍⚕️ Any swap | "Same composition — show this to the pharmacist." **The pharmacist decides** |

## 🛠️ Tech stack

<p align="center">
  <img src="https://img.shields.io/badge/React_19-20232A?style=for-the-badge&logo=react&logoColor=61DAFB" alt="React 19">
  <img src="https://img.shields.io/badge/TypeScript-3178C6?style=for-the-badge&logo=typescript&logoColor=white" alt="TypeScript">
  <img src="https://img.shields.io/badge/Vite-646CFF?style=for-the-badge&logo=vite&logoColor=white" alt="Vite">
  <img src="https://img.shields.io/badge/Tailwind_CSS_4-06B6D4?style=for-the-badge&logo=tailwindcss&logoColor=white" alt="Tailwind CSS 4">
  <img src="https://img.shields.io/badge/PWA-5A0FC8?style=for-the-badge&logo=pwa&logoColor=white" alt="PWA">
  <img src="https://img.shields.io/badge/Zustand-443E38?style=for-the-badge&logo=react&logoColor=white" alt="Zustand">
  <img src="https://img.shields.io/badge/Vitest-6E9F18?style=for-the-badge&logo=vitest&logoColor=white" alt="Vitest">
  <img src="https://img.shields.io/badge/Cloudflare_Pages-F38020?style=for-the-badge&logo=cloudflarepages&logoColor=white" alt="Cloudflare Pages">
  <img src="https://img.shields.io/badge/Cloudflare_KV-F38020?style=for-the-badge&logo=cloudflare&logoColor=white" alt="Cloudflare KV">
  <img src="https://img.shields.io/badge/Google_Gemini-8E75B2?style=for-the-badge&logo=googlegemini&logoColor=white" alt="Google Gemini">
  <img src="https://img.shields.io/badge/Google_Sheets_API-34A853?style=for-the-badge&logo=googlesheets&logoColor=white" alt="Google Sheets API">
  <img src="https://img.shields.io/badge/Python-3776AB?style=for-the-badge&logo=python&logoColor=white" alt="Python">
</p>

| Layer | Choice |
|---|---|
| 📱 App | React 19 + TypeScript (strict) + Vite, installable PWA (`vite-plugin-pwa`) |
| 🎨 Styling | Tailwind CSS 4, self-hosted Noto Sans Devanagari |
| 🧠 Rules engine | Pure TypeScript in `src/core/`: composition key, matcher, free list, cascade, planner, confidence, strip check |
| ☁️ Server | Cloudflare Pages Functions: `/api/ocr`, `/api/stock`, `/api/stock/tap`, `/api/signal` + Cloudflare KV |
| 🤖 AI | Google Gemini Vision for prescription and strip photos |
| 📊 Stock | Google Sheets API v4 (read-only), outlets' own stock sheets |
| 🗂️ Data | Python build scripts → precached JSON bundle (~1 MB gzipped) |
| ✅ Quality | Vitest (285 tests), `tsc` strict, oxlint, data validator |

## 🏗️ Architecture

```text
 Patient's phone (PWA, offline)            Cloudflare Pages Functions           External
 ┌──────────────────────────────┐        ┌───────────────────────────┐      ┌──────────────────┐
 │ React UI · Hindi first       │ ─────▶ │ /api/ocr                  │ ───▶ │ Gemini Vision    │
 │ Rules engine (TypeScript)    │        │ /api/stock                │ ───▶ │ Google Sheets API│
 │ Precached data bundle        │        │ /api/stock/tap            │      └──────────────────┘
 │ NLEM · NHSRC EDL · PMBI      │        │ /api/signal               │ ───▶  Cloudflare KV
 │ 212 Kendras · CDSCO NSQ      │        │ keys held as secrets      │       (taps, signals)
 └──────────────────────────────┘        └───────────────────────────┘
```

## 🚀 Run locally

```bash
git clone https://github.com/Jagritipandey625/Dawa-Setu.git
cd Dawa-Setu
git config core.hooksPath .githooks
npm install --cache ./.npm-cache
npm run dev        # local dev server
npm run test       # 285 tests
npm run build      # production build
```

Deploying and secrets: [`docs/DEPLOY.md`](docs/DEPLOY.md).

## 📚 Data sources

| Real public data | Demo data (labelled "Demo" in the app) |
|---|---|
| NLEM 2022 · NHSRC facility-wise EDL / AAM EML | Outlet stock and stock sheets |
| PMBI Jan Aushadhi products, MRP and 212 Lucknow Kendras | Radar history and counter taps |
| NPPA ceiling prices · CDSCO NSQ alerts (Aug–Oct 2026) | 2 NSQ entries with fictional makers |
| OpenStreetMap · CAG Reports No. 2/2019 and No. 8/2024 | Sample strips and prescription |

No public stock data exists, so the mentors approved realistic, labelled demo data. Details: `data/INGESTION_LOG.md`.

> ⚠️ **Hackathon prototype. Not medical advice.** Medicine data is `demo_unverified` (built from public lists,
> not pharmacist-checked).

## 📖 Docs

| | |
|---|---|
| 📋 [`docs/PLAN.md`](docs/PLAN.md) | Full product and technical plan |
| 🧭 [`docs/DECISIONS.md`](docs/DECISIONS.md) | Decisions log |
| 🧪 [`docs/TEST_REPORT.md`](docs/TEST_REPORT.md) | QA and two-device test report |
| 🎬 [`docs/DEMO_SCRIPT.md`](docs/DEMO_SCRIPT.md) | Live demo script |
| 🏛️ [`docs/RESEARCH_GOVT_FREE_MEDICINE.md`](docs/RESEARCH_GOVT_FREE_MEDICINE.md) | How the free-medicine system works today |
| 🤝 [`CLAUDE.md`](CLAUDE.md) | Project rules and context |

## 👥 Team

**Manoj Kharkar** · **Jagriti Pandey**
