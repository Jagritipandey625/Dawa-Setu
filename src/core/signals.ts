// Anonymous patient signals (issue #19, docs/PLAN.md §6.8). Owner: Manoj.
// Pure: the clock (`now`) and the storage (localStorage in the app, a Map in tests) are injected.
//
// Privacy rule (CLAUDE.md §2, test T30): a signal has EXACTLY five fields {facilityId, key, status, ts, source}.
// No location finer than the facility, no device id, no user data. Anything else is stripped on read and write.

import type { CompositionKey, PatientSignal } from './types'

/** localStorage key that holds this phone's signals (JSON array). */
export const SIGNALS_STORAGE_KEY = 'ds.signals'
/** Keep at most this many signals on the phone (oldest dropped first). */
export const MAX_STORED_SIGNALS = 500
/** Drop stored signals older than this. */
export const RETENTION_DAYS = 30

const HOUR_MS = 3_600_000
const DAY_MS = 24 * HOUR_MS
/** Signals up to this far in the future still count (another phone's clock may be ahead). */
const FUTURE_SKEW_MS = HOUR_MS

/** The part of `Storage` we use, so tests can pass an in-memory store. */
export interface KeyValueStore {
  getItem(key: string): string | null
  setItem(key: string, value: string): void
}

/** Build a signal with exactly the five allowed fields. Throws on bad input (a caller bug, not user input). */
export function makeSignal(input: {
  facilityId: string
  key: CompositionKey
  status: 'got' | 'not_given'
  now: Date
}): PatientSignal {
  if (!input.facilityId || !input.key) throw new TypeError('signal needs facilityId and key')
  if (input.status !== 'got' && input.status !== 'not_given') throw new TypeError(`bad signal status: ${String(input.status)}`)
  return { facilityId: input.facilityId, key: input.key, status: input.status, ts: input.now.toISOString(), source: 'patient_tap' }
}

/** Keep only well-formed signals, rebuilt with exactly the five fields (extra fields are dropped). */
export function sanitizeSignals(raw: unknown): PatientSignal[] {
  if (!Array.isArray(raw)) return []
  const out: PatientSignal[] = []
  for (const s of raw as Record<string, unknown>[]) {
    if (
      s && typeof s === 'object' &&
      typeof s.facilityId === 'string' && s.facilityId &&
      typeof s.key === 'string' && s.key &&
      (s.status === 'got' || s.status === 'not_given') &&
      typeof s.ts === 'string' && !Number.isNaN(Date.parse(s.ts)) &&
      s.source === 'patient_tap'
    ) {
      out.push({ facilityId: s.facilityId, key: s.key as CompositionKey, status: s.status, ts: s.ts, source: 'patient_tap' })
    }
  }
  return out
}

/** This phone's stored signals (unreadable storage -> empty list). */
export function readSignals(store: KeyValueStore): PatientSignal[] {
  try {
    return sanitizeSignals(JSON.parse(store.getItem(SIGNALS_STORAGE_KEY) ?? '[]'))
  } catch {
    return []
  }
}

/**
 * Record a Got it / Not given tap: append it to the phone's list (dropping signals older than RETENTION_DAYS and
 * keeping the newest MAX_STORED_SIGNALS) and return it, so the caller can queue it for /api/signal (#41).
 */
export function record(
  store: KeyValueStore,
  input: { facilityId: string; key: CompositionKey; status: 'got' | 'not_given'; now: Date },
): PatientSignal {
  const signal = makeSignal(input)
  const cutoff = input.now.getTime() - RETENTION_DAYS * DAY_MS
  const kept = readSignals(store).filter((s) => Date.parse(s.ts) >= cutoff)
  kept.push(signal)
  store.setItem(SIGNALS_STORAGE_KEY, JSON.stringify(kept.slice(-MAX_STORED_SIGNALS)))
  return signal
}

/** One piece of stock evidence from a patient tap, for the confidence engine (#39). Never VERIFIED on its own. */
export interface SignalEvidence {
  status: 'in_stock' | 'out_of_stock'
  ts: string
  verificationSource: 'patient_report'
}

/**
 * Patient taps about one (outlet, key) as stock evidence, newest first: Got it -> in_stock, Not given ->
 * out_of_stock. A signal's facilityId is the outlet the patient was at.
 */
export function toEvidence(signals: readonly PatientSignal[], outletId: string, key: CompositionKey): SignalEvidence[] {
  return signals
    .filter((s) => s.facilityId === outletId && s.key === key)
    .map((s) => ({ status: s.status === 'got' ? 'in_stock' : 'out_of_stock', ts: s.ts, verificationSource: 'patient_report' }) as const)
    .sort((a, b) => Date.parse(b.ts) - Date.parse(a.ts))
}

/** Radar row: counts for one facility and composition over the window. */
export interface SignalCount {
  facilityId: string
  key: CompositionKey
  notGiven: number
  got: number
  /** ISO time of the newest signal in the window. */
  last: string
}

/**
 * Counts per (facility, key) over the last `days` days, for the radar (#27). Sorted: most "Not given" first, then
 * newest, then by id (stable).
 * - `seed`: demo signals (radar.seed.json, already anchored to load time).
 * - `local`: this phone's signals NOT yet synced. Synced ones are already inside `remote`; passing them again
 *   would count them twice.
 * - `remote`: counts from GET /api/signal?days=N (already limited to the window by the server).
 */
export function aggregate(
  seed: readonly PatientSignal[],
  local: readonly PatientSignal[],
  remote: readonly SignalCount[],
  now: Date,
  days = 7,
): SignalCount[] {
  const from = now.getTime() - days * DAY_MS
  const to = now.getTime() + FUTURE_SKEW_MS
  const rows = new Map<string, SignalCount>()
  const add = (facilityId: string, key: CompositionKey, notGiven: number, got: number, last: string) => {
    const id = `${facilityId}\u0000${key}`
    const row = rows.get(id)
    if (!row) {
      rows.set(id, { facilityId, key, notGiven, got, last })
      return
    }
    row.notGiven += notGiven
    row.got += got
    if (Date.parse(last) > Date.parse(row.last)) row.last = last
  }
  for (const s of [...seed, ...local]) {
    const t = Date.parse(s.ts)
    if (Number.isNaN(t) || t < from || t > to) continue
    add(s.facilityId, s.key, s.status === 'not_given' ? 1 : 0, s.status === 'got' ? 1 : 0, s.ts)
  }
  for (const r of remote) add(r.facilityId, r.key, r.notGiven, r.got, r.last)
  return [...rows.values()].sort(
    (a, b) =>
      b.notGiven - a.notGiven ||
      Date.parse(b.last) - Date.parse(a.last) ||
      a.facilityId.localeCompare(b.facilityId) ||
      a.key.localeCompare(b.key),
  )
}
