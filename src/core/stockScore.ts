// Confidence engine (issue #39, docs/PLAN.md §6.9). Owner: Manoj. Pure: no React, no fetch, `now` injected.
//
// All stock evidence for one (outlet, key) -> one StockOutlook. This is the ONLY place that decides the stock
// outlook; the UI maps it to words with `badgeKind` and never decides a badge itself (CLAUDE.md §2).
// "Available" only when recently in + VERIFIED. Patient reports are never VERIFIED. No percentages anywhere.
//
// Evidence: the newest outlet-sheet row, the newest counter tap, and every patient tap of the last 72 h.
// Weight of one piece: w = base(source) x 0.5^(ageHours / halfLife); in_stock adds +w, out_of_stock adds -w.
//   evidence = sum of w;  evidence < MIN_EVIDENCE -> unknown
//   net > 0.3 x evidence -> recently_in;  net < -0.3 x evidence -> recently_out;  else mixed.
// MIN_EVIDENCE is 0.1, not the 0.5 first written in PLAN §6.9: with 0.5 a single patient tap (w <= 0.5) could
// never count (contradicts T27) and a lone 30 h old sheet row would read "Stock not known" instead of the
// "Possibly available · 30 h ago" of PLAN §4.4. With 0.1 any named-source row inside 72 h counts, and a lone
// patient tap counts for about a day.

import { confidenceOf, ESTIMATED_MAX_HOURS, hoursSince } from './freshness'
import type { CompositionKey, PatientSignal, StockDataSource, StockOutlook, StockRow, VerificationSource } from './types'

/** One piece of stock evidence. A StockRow maps to it directly; patient signals via `signalEvidence`. */
export interface Evidence {
  status: 'in_stock' | 'out_of_stock'
  /** ISO timestamp; null or unreadable -> ignored (contributes nothing). */
  ts: string | null
  verificationSource: VerificationSource
  /** Where it comes from; missing -> treated as demo ('simulated'), so the UI shows the Demo tag. */
  dataSource?: StockDataSource
}

export const WEIGHTS: Record<VerificationSource, { base: number; halfLifeHours: number }> = {
  outlet_sheet: { base: 1, halfLifeHours: 24 },
  counter_tap: { base: 1, halfLifeHours: 24 },
  patient_report: { base: 0.5, halfLifeHours: 12 },
}
/** Evidence older than this is ignored (same as the ESTIMATED limit). */
export const WINDOW_HOURS = ESTIMATED_MAX_HOURS
export const MIN_EVIDENCE = 0.1
export const DIRECTION_SHARE = 0.3
/** "N patients got it today" counts taps in the last 24 h. */
export const PATIENT_LINE_HOURS = 24

/** Evidence strength 1-5 from the summed weight (shown only inside "How do we know?"). */
function strengthOf(evidence: number): 1 | 2 | 3 | 4 | 5 {
  if (evidence < 0.5) return 1
  if (evidence < 1) return 2
  if (evidence < 2) return 3
  if (evidence < 3) return 4
  return 5
}

/**
 * Evidence lines for the UI, as `kind|param` strings (the UI renders them through i18n):
 * - `sheet|<iso ts>`  "Store sheet updated 09:05"   (newest outlet-sheet piece)
 * - `counter|<iso ts>` "Counter updated 09:05"       (newest counter tap)
 * - `patients_got|<n>` "n patients got it today"     (patient reports, last 24 h)
 * - `patients_not_given|<n>` "n patients were not given it today"
 * At most 3 lines: named sources first (newest first), then patient counts.
 */
export type EvidenceLine =
  | { kind: 'sheet' | 'counter'; ts: string }
  | { kind: 'patients_got' | 'patients_not_given'; count: number }

export function parseEvidenceLine(line: string): EvidenceLine | null {
  const [kind, param] = line.split('|')
  if (!param) return null
  if (kind === 'sheet' || kind === 'counter') return { kind, ts: param }
  if (kind === 'patients_got' || kind === 'patients_not_given') {
    const count = Number(param)
    return Number.isInteger(count) && count > 0 ? { kind, count } : null
  }
  return null
}

const EMPTY: StockOutlook = { outlook: 'unknown', confidence: 'UNKNOWN', strength: null, newest: null, lines: [] }

/** All evidence for one (outlet, key) -> StockOutlook (PLAN §6.9). */
export function scoreStock(evidence: readonly Evidence[], now: Date): StockOutlook {
  const inWindow = evidence
    .map((e) => ({ e, h: hoursSince(e.ts, now) }))
    .filter((x): x is { e: Evidence; h: number } => x.h !== null && x.h <= WINDOW_HOURS)
  // A sheet row or a counter tap is the outlet's CURRENT state: a newer one from the same source replaces the older
  // one (the counter correcting itself is not a second vote). Patient taps are separate events and all count.
  const newestNamed = new Map<VerificationSource, number>()
  for (const x of inWindow)
    if (x.e.verificationSource !== 'patient_report') newestNamed.set(x.e.verificationSource, Math.min(newestNamed.get(x.e.verificationSource) ?? Infinity, x.h))
  const live = inWindow.filter((x) => x.e.verificationSource === 'patient_report' || x.h === newestNamed.get(x.e.verificationSource))
  if (!live.length) return EMPTY

  let total = 0
  let net = 0
  for (const { e, h } of live) {
    const { base, halfLifeHours } = WEIGHTS[e.verificationSource]
    const w = base * 0.5 ** (h / halfLifeHours)
    total += w
    net += e.status === 'in_stock' ? w : -w
  }

  // newest piece; on a tie a named source wins over a patient report (it is the stronger claim)
  const byNewest = [...live].sort((a, b) => a.h - b.h || Number(a.e.verificationSource === 'patient_report') - Number(b.e.verificationSource === 'patient_report'))
  const newestE = byNewest[0]!.e
  const newest = { source: newestE.verificationSource, ts: newestE.ts!, dataSource: newestE.dataSource ?? ('simulated' as const) }

  const lines: string[] = []
  for (const src of ['outlet_sheet', 'counter_tap'] as const) {
    const n = byNewest.find((x) => x.e.verificationSource === src)
    if (n) lines.push(`${src === 'outlet_sheet' ? 'sheet' : 'counter'}|${n.e.ts}`)
  }
  lines.sort((a, b) => Date.parse(b.split('|')[1]!) - Date.parse(a.split('|')[1]!))
  const recentPatients = live.filter((x) => x.e.verificationSource === 'patient_report' && x.h <= PATIENT_LINE_HOURS)
  const got = recentPatients.filter((x) => x.e.status === 'in_stock').length
  const notGiven = recentPatients.length - got
  if (got) lines.push(`patients_got|${got}`)
  if (notGiven) lines.push(`patients_not_given|${notGiven}`)

  const outlook =
    total < MIN_EVIDENCE
      ? 'unknown'
      : net > DIRECTION_SHARE * total
        ? 'recently_in'
        : net < -DIRECTION_SHARE * total
          ? 'recently_out'
          : 'mixed'
  return {
    outlook,
    confidence: confidenceOf({ lastUpdatedAt: newest.ts, verificationSource: newest.source }, now),
    strength: strengthOf(total),
    newest,
    lines: lines.slice(0, 3),
  }
}

/** The five badge kinds (i18n keys under `stock.badge.*`, PLAN §4.4). */
export type BadgeKind = 'available' | 'possibly_available' | 'reported_out' | 'mixed' | 'unknown'

/** Outlook -> badge kind. "available" ONLY for recently_in + VERIFIED. */
export function badgeKind(o: Pick<StockOutlook, 'outlook' | 'confidence'>): BadgeKind {
  switch (o.outlook) {
    case 'recently_in':
      return o.confidence === 'VERIFIED' ? 'available' : o.confidence === 'ESTIMATED' ? 'possibly_available' : 'unknown'
    case 'recently_out':
      return 'reported_out'
    case 'mixed':
      return 'mixed'
    default:
      return 'unknown'
  }
}

/** StockRow -> Evidence. */
export function rowEvidence(r: StockRow): Evidence {
  return { status: r.status, ts: r.lastUpdatedAt, verificationSource: r.verificationSource, dataSource: r.dataSource }
}

/** One patient tap -> Evidence (got -> in_stock, not_given -> out_of_stock). */
function tapEvidence(s: PatientSignal, dataSource: StockDataSource): Evidence {
  return { status: s.status === 'got' ? 'in_stock' : 'out_of_stock', ts: s.ts, verificationSource: 'patient_report', dataSource }
}

/** Patient taps for one facility + key -> Evidence. */
export function signalEvidence(signals: readonly PatientSignal[], outletId: string, key: CompositionKey, dataSource: StockDataSource): Evidence[] {
  return signals.filter((s) => s.facilityId === outletId && s.key === key).map((s) => tapEvidence(s, dataSource))
}

/**
 * Outlook lookup for the cascade: stock rows (demo + live) plus patient taps. Patient taps come in two groups so
 * their data source is right: `demoSignals` (radar seed, Demo tag) and `liveSignals` (taps on this device / synced).
 * Indexes once; each lookup is O(pieces for that outlet+key).
 */
export function makeOutlookOf(input: {
  stock: readonly StockRow[]
  demoSignals?: readonly PatientSignal[]
  liveSignals?: readonly PatientSignal[]
  /** Data source to tag live patient taps with. Default 'simulated': in the demo build every tap shows "Demo". */
  liveSignalSource?: StockDataSource
  now: Date
}): (outletId: string, key: CompositionKey | null) => StockOutlook {
  const idx = new Map<string, Evidence[]>()
  const add = (id: string, e: Evidence) => {
    const list = idx.get(id)
    if (list) list.push(e)
    else idx.set(id, [e])
  }
  for (const r of input.stock) add(`${r.outletId}|${r.key}`, rowEvidence(r))
  const addSignals = (signals: readonly PatientSignal[] | undefined, dataSource: StockDataSource) => {
    for (const s of signals ?? []) add(`${s.facilityId}|${s.key}`, tapEvidence(s, dataSource))
  }
  addSignals(input.demoSignals, 'simulated')
  addSignals(input.liveSignals, input.liveSignalSource ?? 'simulated')
  return (outletId, key) => (key ? scoreStock(idx.get(`${outletId}|${key}`) ?? [], input.now) : EMPTY)
}
