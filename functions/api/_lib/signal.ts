// Anonymous patient signals on Cloudflare KV (issue #41, docs/PLAN.md §6.8, §7.6). Owner: Manoj. Pure helpers + handler.
//
// POST /api/signal   one signal or an array of up to MAX_BATCH signals, each EXACTLY
//                    { facilityId, key, status: 'got'|'not_given', ts, source: 'patient_tap' }  (T30; extra field -> 400)
//   -> KV `sig:<facilityId>:<key>:<ts>:<status>` = the signal (also as list metadata), TTL 15 days.
//   ts = the tap time, clamped to the server clock (a signal can never claim to be newer than now); older than
//   MAX_DAYS -> 400. The KV key is deterministic, so a retried send (response lost) is stored once.
// GET  /api/signal[?days=7][&facilityId=...]        -> { days, counts: SignalCount[] }  (radar, aggregate(remote))
// GET  /api/signal?view=signals[&hours=72][&facilityId=...] -> { hours, signals: PatientSignal[] } newest first
//                                                     (confidence engine: patient taps as stock evidence)
//
// Patients are anonymous: no PIN, no login. Privacy: only the five fields are stored. The caller's IP is used only
// for an in-memory per-minute rate limit inside this isolate; it is never written to KV, logged or returned.

import { aggregate, type SignalCount } from '../../../src/core/signals'
import type { CompositionKey, PatientSignal } from '../../../src/core/types'
import { KEY_RE, MAX_LIST_PAGES, OUTLET_RE, type KVLike } from './counterTap'

export interface SignalEnv {
  DS_KV?: KVLike
}

export const SIGNAL_PREFIX = 'sig:'
/** Longest window the GET serves (the radar's trend compares the last 7 days with the 7 before). */
export const MAX_DAYS = 14
export const SIGNAL_TTL_SECONDS = (MAX_DAYS + 1) * 24 * 3600
export const MAX_BATCH = 20
export const MAX_BODY_CHARS = 8000
/** Signals per IP per minute (a hospital Wi-Fi or mobile carrier puts many phones behind one IP: be generous). */
export const RATE_LIMIT_PER_MIN = 60
/** Reuse one KV listing for this long inside an isolate (KV list operations are metered; the radar polls). */
export const LIST_CACHE_MS = 5000
const DEFAULT_DAYS = 7
const DEFAULT_HOURS = 72
const MAX_HOURS = 7 * 24
const MAX_SIGNALS_RETURNED = 2000
const DAY_MS = 24 * 3_600_000
const FIELDS = ['facilityId', 'key', 'status', 'ts', 'source'] as const

const json = (body: unknown, status = 200, extra: Record<string, string> = {}) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', ...extra },
  })
const fail = (status: number, error: string, extra: Record<string, string> = {}) => json({ error }, status, extra)

/** Validate one signal: exactly the five fields, well-formed. Returns it with ts clamped to now, or null. */
export function parseSignal(raw: unknown, now: Date): PatientSignal | null {
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) return null
  const s = raw as Record<string, unknown>
  const keys = Object.keys(s)
  if (keys.length !== FIELDS.length || !FIELDS.every((f) => keys.includes(f))) return null
  if (typeof s.facilityId !== 'string' || !OUTLET_RE.test(s.facilityId)) return null
  if (typeof s.key !== 'string' || s.key.length > 200 || !KEY_RE.test(s.key)) return null
  if (s.status !== 'got' && s.status !== 'not_given') return null
  if (s.source !== 'patient_tap') return null
  const t = typeof s.ts === 'string' ? Date.parse(s.ts) : NaN
  if (Number.isNaN(t) || t < now.getTime() - MAX_DAYS * DAY_MS) return null
  const ts = new Date(Math.min(t, now.getTime())).toISOString()
  return { facilityId: s.facilityId, key: s.key as CompositionKey, status: s.status, ts, source: 'patient_tap' }
}

/** Validate a POST body: one signal or an array of 1..MAX_BATCH. Any bad signal rejects the whole body. */
export function parseSignalBody(body: unknown, now: Date): PatientSignal[] | 'bad_request' {
  const list = Array.isArray(body) ? body : [body]
  if (list.length === 0 || list.length > MAX_BATCH) return 'bad_request'
  const out: PatientSignal[] = []
  for (const raw of list) {
    const s = parseSignal(raw, now)
    if (!s) return 'bad_request'
    out.push(s)
  }
  return out
}

/** A KV list entry's metadata -> signal, or null if it is not one of ours. */
export function signalFromMetadata(m: unknown): PatientSignal | null {
  if (typeof m !== 'object' || m === null) return null
  const r = m as Record<string, unknown>
  if (typeof r.facilityId !== 'string' || typeof r.key !== 'string' || typeof r.ts !== 'string') return null
  if (r.status !== 'got' && r.status !== 'not_given') return null
  if (Number.isNaN(Date.parse(r.ts))) return null
  return { facilityId: r.facilityId, key: r.key as CompositionKey, status: r.status, ts: r.ts, source: 'patient_tap' }
}

export const signalKvKey = (s: PatientSignal) => `${SIGNAL_PREFIX}${s.facilityId}:${s.key}:${s.ts}:${s.status}`

/** Per-isolate memory: rate-limit windows and the last KV listing. Injected so tests start clean. */
export interface SignalState {
  hits: Map<string, { start: number; n: number }>
  cache: { at: number; signals: PatientSignal[] } | null
}
export const createSignalState = (): SignalState => ({ hits: new Map(), cache: null })
const defaultState = createSignalState()

/** Fixed one-minute window per client. Returns false when `n` more signals would go over the limit. */
export function allow(state: SignalState, client: string, n: number, nowMs: number): boolean {
  if (state.hits.size > 5000) {
    for (const [k, v] of state.hits) if (nowMs - v.start >= 60_000) state.hits.delete(k)
  }
  let w = state.hits.get(client)
  if (!w || nowMs - w.start >= 60_000) {
    w = { start: nowMs, n: 0 }
    state.hits.set(client, w)
  }
  if (w.n + n > RATE_LIMIT_PER_MIN) return false
  w.n += n
  return true
}

async function listSignals(kv: KVLike, state: SignalState, nowMs: number): Promise<PatientSignal[]> {
  if (state.cache && nowMs - state.cache.at < LIST_CACHE_MS) return state.cache.signals
  const signals: PatientSignal[] = []
  let cursor: string | undefined
  for (let page = 0; page < MAX_LIST_PAGES; page++) {
    const res = await kv.list({ prefix: SIGNAL_PREFIX, cursor, limit: 1000 })
    for (const k of res.keys) {
      const s = signalFromMetadata(k.metadata)
      if (s) signals.push(s)
    }
    if (res.list_complete || !res.cursor) break
    cursor = res.cursor
  }
  state.cache = { at: nowMs, signals }
  return signals
}

/** Integer query parameter in [1, max]; absent -> fallback; anything else -> null. */
function intParam(v: string | null, fallback: number, max: number): number | null {
  if (v === null) return fallback
  if (!/^\d{1,3}$/.test(v)) return null
  const n = Number(v)
  return n >= 1 && n <= max ? n : null
}

export async function handleSignal(
  request: Request,
  env: SignalEnv,
  now: Date = new Date(),
  state: SignalState = defaultState,
): Promise<Response> {
  if (!env.DS_KV) return fail(503, 'signals_unavailable')
  const nowMs = now.getTime()

  if (request.method === 'GET') {
    const q = new URL(request.url).searchParams
    const facilityId = q.get('facilityId')
    if (facilityId !== null && !OUTLET_RE.test(facilityId)) return fail(400, 'bad_request')
    const view = q.get('view')
    if (view !== null && view !== 'counts' && view !== 'signals') return fail(400, 'bad_request')
    const all = (await listSignals(env.DS_KV, state, nowMs)).filter((s) => facilityId === null || s.facilityId === facilityId)
    if (view === 'signals') {
      const hours = intParam(q.get('hours'), DEFAULT_HOURS, MAX_HOURS)
      if (hours === null) return fail(400, 'bad_request')
      const from = nowMs - hours * 3_600_000
      const signals = all
        .filter((s) => Date.parse(s.ts) >= from)
        .sort((a, b) => Date.parse(b.ts) - Date.parse(a.ts) || a.facilityId.localeCompare(b.facilityId) || a.key.localeCompare(b.key))
        .slice(0, MAX_SIGNALS_RETURNED)
      return json({ hours, signals })
    }
    const days = intParam(q.get('days'), DEFAULT_DAYS, MAX_DAYS)
    if (days === null) return fail(400, 'bad_request')
    const counts: SignalCount[] = aggregate([], all, [], now, days)
    return json({ days, counts })
  }

  if (request.method !== 'POST') return fail(405, 'method_not_allowed')
  let body: unknown
  try {
    const text = await request.text()
    if (text.length > MAX_BODY_CHARS) return fail(413, 'too_large')
    body = JSON.parse(text)
  } catch {
    return fail(400, 'bad_request')
  }
  const signals = parseSignalBody(body, now)
  if (signals === 'bad_request') return fail(400, 'bad_request')
  // The IP stays in this isolate's memory for at most a minute; it is never stored or returned.
  const client = request.headers.get('cf-connecting-ip') ?? 'local'
  if (!allow(state, client, signals.length, nowMs)) return fail(429, 'rate_limited', { 'retry-after': '60' })
  await Promise.all(
    signals.map((s) => env.DS_KV!.put(signalKvKey(s), JSON.stringify(s), { expirationTtl: SIGNAL_TTL_SECONDS, metadata: s })),
  )
  state.cache = null // the next GET in this isolate sees the new signals
  return json({ ok: true, stored: signals.length }, 201)
}
