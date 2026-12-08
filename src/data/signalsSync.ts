// Patient signals sync (issue #41, docs/PLAN.md §6.8, §7.6). Owner: Manoj.
//
// Signals are recorded on the phone by `record()` in src/core/signals.ts (localStorage 'ds.signals'). This module
// sends the ones not yet sent to /api/signal (4 s timeout, batches of 20) when online, remembers which were sent
// ('ds.signalsSynced', ids only), and fetches what every phone reported: aggregated counts for the radar and recent
// signals for the confidence engine, both cached in localStorage so they still show offline.
//
// Privacy (CLAUDE.md §2, T30): only the five fields {facilityId, key, status, ts, source} ever leave the phone.
// Nothing here throws: on any failure the signals stay queued and the caller falls back to this device + seed.

import { readSignals, sanitizeSignals, type KeyValueStore, type SignalCount } from '@/core/signals'
import type { CompositionKey, PatientSignal } from '@/core/types'

export const SIGNAL_ENDPOINT = '/api/signal'
export const SIGNAL_TIMEOUT_MS = 4000
/** Ids of this phone's signals that the server has (or rejected for good). */
export const SIGNALS_SYNCED_KEY = 'ds.signalsSynced'
/** Last fetched aggregate counts, per window (and facility filter). */
export const SIGNAL_COUNTS_KEY = 'ds.signalCounts'
/** Last fetched recent signals from every phone (for the confidence engine). */
export const SIGNALS_REMOTE_KEY = 'ds.signalsRemote'
export const SIGNAL_BATCH = 20
/** The server keeps 14 days and rejects older signals; older ones are not sent. */
export const MAX_SEND_AGE_DAYS = 14
const DAY_MS = 24 * 3_600_000
const MAX_CACHED_WINDOWS = 6
const MAX_REMOTE_SIGNALS = 2000

interface Net {
  fetchImpl?: typeof fetch
  timeoutMs?: number
  online?: boolean
}

/** Identity of one signal (the five fields; two taps in the same millisecond are one tap). */
export const signalId = (s: PatientSignal) => `${s.facilityId}|${s.key}|${s.status}|${s.ts}`

function readJson(store: KeyValueStore, k: string): unknown {
  try {
    return JSON.parse(store.getItem(k) ?? 'null')
  } catch {
    return null
  }
}
function write(store: KeyValueStore, k: string, v: unknown): void {
  try {
    store.setItem(k, JSON.stringify(v))
  } catch {
    // storage full or blocked: the next flush simply retries
  }
}

function syncedIds(store: KeyValueStore): Set<string> {
  const v = readJson(store, SIGNALS_SYNCED_KEY)
  return new Set(Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string') : [])
}

/** Remember these signals as sent; ids of signals no longer on the phone are pruned. */
function markSynced(store: KeyValueStore, done: readonly PatientSignal[]): void {
  const ids = syncedIds(store)
  for (const s of done) ids.add(signalId(s))
  const onPhone = new Set(readSignals(store).map(signalId))
  write(store, SIGNALS_SYNCED_KEY, [...ids].filter((id) => onPhone.has(id)))
}

/**
 * This phone's signals the server does not have yet. Pass these as `local` to `aggregate(seed, local, remote)`:
 * synced ones are already inside the remote counts.
 */
export function unsyncedSignals(store: KeyValueStore): PatientSignal[] {
  const ids = syncedIds(store)
  return readSignals(store).filter((s) => !ids.has(signalId(s)))
}

/** Signals waiting to be sent ("will send when online"): unsynced and young enough for the server. */
export function pendingSignals(store: KeyValueStore, now: Date = new Date()): PatientSignal[] {
  const cutoff = now.getTime() - MAX_SEND_AGE_DAYS * DAY_MS
  return unsyncedSignals(store).filter((s) => Date.parse(s.ts) >= cutoff)
}

async function timed(url: string, init: RequestInit, net: Net): Promise<Response> {
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), net.timeoutMs ?? SIGNAL_TIMEOUT_MS)
  try {
    return await (net.fetchImpl ?? fetch)(url, { ...init, signal: controller.signal })
  } finally {
    clearTimeout(timer)
  }
}

const isOnline = (net: Net) => net.online ?? (typeof navigator === 'undefined' ? true : navigator.onLine)

export type SignalFlushResult = {
  sent: number
  pending: number
  error: null | 'offline' | 'rate_limited' | 'unavailable' | 'network'
}

type Outcome = 'ok' | 'rejected' | Exclude<SignalFlushResult['error'], null>

async function send(batch: readonly PatientSignal[], net: Net): Promise<Outcome> {
  // sanitizeSignals rebuilds every object with exactly the five fields (T30).
  const body = JSON.stringify(sanitizeSignals(batch))
  let status: number
  try {
    status = (await timed(SIGNAL_ENDPOINT, { method: 'POST', headers: { 'content-type': 'application/json' }, body }, net)).status
  } catch {
    return 'network'
  }
  if (status === 200 || status === 201) return 'ok'
  if (status === 429) return 'rate_limited'
  if (status === 503 || status === 404 || status === 405) return 'unavailable'
  if (status >= 500) return 'network'
  return 'rejected' // 400 / 413: this body will never be accepted
}

const inFlight = new WeakMap<KeyValueStore, Promise<SignalFlushResult>>()

/**
 * Send this phone's unsent signals, oldest first, in batches. Sent signals are marked synced (sent once). A batch the
 * server rejects is retried one by one so one bad signal cannot hold back the others; a signal rejected on its own
 * is dropped from the queue. Offline, rate-limited, unavailable or network errors keep the rest queued. Concurrent
 * calls for the same store share one run. Never throws.
 */
export function flushSignals(store: KeyValueStore, net: Net & { now?: Date } = {}): Promise<SignalFlushResult> {
  const running = inFlight.get(store)
  if (running) return running
  const run = doFlush(store, net).finally(() => inFlight.delete(store))
  inFlight.set(store, run)
  return run
}

async function doFlush(store: KeyValueStore, net: Net & { now?: Date }): Promise<SignalFlushResult> {
  const now = net.now ?? new Date()
  try {
    const queue = pendingSignals(store, now).sort((a, b) => Date.parse(a.ts) - Date.parse(b.ts))
    if (!queue.length) return { sent: 0, pending: 0, error: null }
    if (!isOnline(net)) return { sent: 0, pending: queue.length, error: 'offline' }
    let sent = 0
    let error: SignalFlushResult['error'] = null
    outer: for (let i = 0; i < queue.length; i += SIGNAL_BATCH) {
      const batch = queue.slice(i, i + SIGNAL_BATCH)
      const outcome = await send(batch, net)
      if (outcome === 'ok') {
        markSynced(store, batch)
        sent += batch.length
        continue
      }
      if (outcome !== 'rejected') {
        error = outcome
        break
      }
      for (const s of batch) {
        const one = batch.length === 1 ? outcome : await send([s], net)
        if (one === 'ok') sent++
        else if (one !== 'rejected') {
          error = one
          break outer
        }
        markSynced(store, [s])
      }
    }
    return { sent, pending: pendingSignals(store, now).length, error }
  } catch {
    return { sent: 0, pending: 0, error: 'network' }
  }
}

function isCount(x: unknown): x is SignalCount {
  const r = x as Record<string, unknown> | null
  return (
    !!r && typeof r.facilityId === 'string' && typeof r.key === 'string' && typeof r.last === 'string' &&
    !Number.isNaN(Date.parse(r.last)) && Number.isInteger(r.notGiven) && Number.isInteger(r.got) &&
    (r.notGiven as number) >= 0 && (r.got as number) >= 0
  )
}
const cleanCount = (c: SignalCount): SignalCount => ({ facilityId: c.facilityId, key: c.key as CompositionKey, notGiven: c.notGiven, got: c.got, last: c.last })

const windowId = (days: number, facilityId?: string) => `${days}|${facilityId ?? ''}`

interface CachedCounts {
  fetchedAt: string
  counts: SignalCount[]
}

/** The last fetched counts for this window (and facility filter), for offline use; null if never fetched. */
export function cachedSignalCounts(store: KeyValueStore, days = 7, facilityId?: string): CachedCounts | null {
  const all = readJson(store, SIGNAL_COUNTS_KEY) as Record<string, unknown> | null
  const hit = all && typeof all === 'object' ? (all[windowId(days, facilityId)] as Record<string, unknown> | undefined) : undefined
  if (!hit || typeof hit.fetchedAt !== 'string' || !Array.isArray(hit.counts)) return null
  return { fetchedAt: hit.fetchedAt, counts: hit.counts.filter(isCount).map(cleanCount) }
}

/**
 * Counts from every phone (GET /api/signal?days=N), the `remote` argument of `aggregate`. Cached on success.
 * Returns null when offline or on any failure (then use `cachedSignalCounts`).
 */
export async function fetchSignalCounts(
  store: KeyValueStore,
  net: Net & { days?: number; facilityId?: string; now?: Date } = {},
): Promise<SignalCount[] | null> {
  if (!isOnline(net)) return null
  const days = net.days ?? 7
  try {
    const q = new URLSearchParams({ days: String(days) })
    if (net.facilityId) q.set('facilityId', net.facilityId)
    const res = await timed(`${SIGNAL_ENDPOINT}?${q}`, { method: 'GET' }, net)
    if (!res.ok) return null
    const body = (await res.json()) as { counts?: unknown }
    if (!Array.isArray(body.counts)) return null
    const counts = body.counts.filter(isCount).map(cleanCount)
    const prev = readJson(store, SIGNAL_COUNTS_KEY)
    const all: Record<string, CachedCounts> = prev && typeof prev === 'object' && !Array.isArray(prev) ? (prev as Record<string, CachedCounts>) : {}
    delete all[windowId(days, net.facilityId)]
    const next = { ...all, [windowId(days, net.facilityId)]: { fetchedAt: (net.now ?? new Date()).toISOString(), counts } }
    const keys = Object.keys(next)
    for (const k of keys.slice(0, Math.max(0, keys.length - MAX_CACHED_WINDOWS))) delete next[k]
    write(store, SIGNAL_COUNTS_KEY, next)
    return counts
  } catch {
    return null
  }
}

/**
 * Recent signals from every phone (GET /api/signal?view=signals&hours=N), for the confidence engine. Cached on
 * success; null when offline or on any failure.
 */
export async function fetchRemoteSignals(store: KeyValueStore, net: Net & { hours?: number } = {}): Promise<PatientSignal[] | null> {
  if (!isOnline(net)) return null
  try {
    const res = await timed(`${SIGNAL_ENDPOINT}?view=signals&hours=${net.hours ?? 72}`, { method: 'GET' }, net)
    if (!res.ok) return null
    const body = (await res.json()) as { signals?: unknown }
    if (!Array.isArray(body.signals)) return null
    const signals = sanitizeSignals(body.signals).slice(0, MAX_REMOTE_SIGNALS)
    write(store, SIGNALS_REMOTE_KEY, signals)
    return signals
  } catch {
    return null
  }
}

/**
 * Patient taps for the confidence engine (`makeOutlookOf({ liveSignals })`): this phone's signals plus the last
 * fetched signals from every phone, each tap once (this phone's synced taps are also in the remote list).
 */
export function liveSignals(store: KeyValueStore): PatientSignal[] {
  const out = new Map<string, PatientSignal>()
  for (const s of [...readSignals(store), ...sanitizeSignals(readJson(store, SIGNALS_REMOTE_KEY))]) out.set(signalId(s), s)
  return [...out.values()]
}

/**
 * Flush now and again whenever the browser comes back online. Returns a function that stops listening.
 * Safe to call where there is no window (does nothing).
 */
export function watchSignalSync(store: KeyValueStore, net: Net = {}): () => void {
  if (typeof window === 'undefined') return () => {}
  const flush = () => void flushSignals(store, net)
  window.addEventListener('online', flush)
  flush()
  return () => window.removeEventListener('online', flush)
}
