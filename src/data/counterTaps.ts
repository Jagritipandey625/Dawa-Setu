// Demo counter mode client (issue #33, docs/PLAN.md §4.3 S10, §7.6). Owner: Manoj.
//
// A counter tap is saved on this device at once (a StockRow the confidence engine reads: verificationSource
// 'counter_tap', dataSource 'counter_mode' -> VERIFIED for 12 h, always with the "Demo" tag), and queued for
// /api/stock/tap. The queue is sent when online (4 s timeout per request); a tap sent late keeps its real tap
// time. Other phones get the taps with `fetchCounterTaps` ("Refresh stock"). Nothing about the person is stored.

import type { CompositionKey, StockRow } from '@/core/types'

/** Same shape as localStorage (injectable for tests). */
export interface KeyValueStore {
  getItem(key: string): string | null
  setItem(key: string, value: string): void
}

export const COUNTER_ROWS_KEY = 'ds.counterRows'
export const COUNTER_QUEUE_KEY = 'ds.counterQueue'
export const COUNTER_ENDPOINT = '/api/stock/tap'
export const COUNTER_TIMEOUT_MS = 4000
export const MAX_COUNTER_ROWS = 300
const KEEP_MS = 7 * 24 * 3600_000

export interface QueuedTap {
  outletId: string
  key: CompositionKey
  status: 'in_stock' | 'out_of_stock'
  tappedAt: string
}

interface Net {
  fetchImpl?: typeof fetch
  timeoutMs?: number
  online?: boolean
}

function readList<T>(store: KeyValueStore, k: string, ok: (x: unknown) => x is T): T[] {
  try {
    const v: unknown = JSON.parse(store.getItem(k) ?? '[]')
    return Array.isArray(v) ? v.filter(ok) : []
  } catch {
    return []
  }
}
const isTapLike = (x: unknown): x is QueuedTap => {
  const r = x as Record<string, unknown> | null
  return (
    !!r && typeof r.outletId === 'string' && typeof r.key === 'string' && typeof r.tappedAt === 'string' &&
    (r.status === 'in_stock' || r.status === 'out_of_stock')
  )
}
const isRow = (x: unknown): x is StockRow => {
  const r = x as Record<string, unknown> | null
  return !!r && typeof r.outletId === 'string' && typeof r.key === 'string' && (r.status === 'in_stock' || r.status === 'out_of_stock')
}

export function toRow(t: { outletId: string; key: string; status: QueuedTap['status']; ts: string }): StockRow {
  return { outletId: t.outletId, key: t.key as CompositionKey, status: t.status, lastUpdatedAt: t.ts, verificationSource: 'counter_tap', dataSource: 'counter_mode' }
}

/** This device's counter rows (newest per outlet + key), for the stock merge. */
export function localCounterRows(store: KeyValueStore): StockRow[] {
  return readList(store, COUNTER_ROWS_KEY, isRow)
}

/** Taps waiting to be sent ("will send when online"). */
export function pendingTaps(store: KeyValueStore): QueuedTap[] {
  return readList(store, COUNTER_QUEUE_KEY, isTapLike)
}

/** Record one counter tap: local row (replaces the previous one for this outlet + key) + queue entry. */
export function recordCounterTap(store: KeyValueStore, tap: { outletId: string; key: CompositionKey; status: QueuedTap['status']; now: Date }): StockRow {
  const ts = tap.now.toISOString()
  const row = toRow({ ...tap, ts })
  const cutoff = tap.now.getTime() - KEEP_MS
  const rows = localCounterRows(store).filter(
    (r) => !(r.outletId === tap.outletId && r.key === tap.key) && Date.parse(r.lastUpdatedAt ?? '') >= cutoff,
  )
  store.setItem(COUNTER_ROWS_KEY, JSON.stringify([row, ...rows].slice(0, MAX_COUNTER_ROWS)))
  const queue = pendingTaps(store).filter((q) => !(q.outletId === tap.outletId && q.key === tap.key))
  store.setItem(COUNTER_QUEUE_KEY, JSON.stringify([...queue, { outletId: tap.outletId, key: tap.key, status: tap.status, tappedAt: ts }]))
  return row
}

/** Undo the last tap for an outlet + key before it is sent (UndoToast). Returns false if it was already sent. */
export function undoCounterTap(store: KeyValueStore, outletId: string, key: CompositionKey): boolean {
  const queue = pendingTaps(store)
  const rest = queue.filter((q) => !(q.outletId === outletId && q.key === key))
  if (rest.length === queue.length) return false
  store.setItem(COUNTER_QUEUE_KEY, JSON.stringify(rest))
  store.setItem(COUNTER_ROWS_KEY, JSON.stringify(localCounterRows(store).filter((r) => !(r.outletId === outletId && r.key === key))))
  return true
}

async function timed(url: string, init: RequestInit, net: Net): Promise<Response> {
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), net.timeoutMs ?? COUNTER_TIMEOUT_MS)
  try {
    return await (net.fetchImpl ?? fetch)(url, { ...init, signal: controller.signal })
  } finally {
    clearTimeout(timer)
  }
}

const isOnline = (net: Net) => net.online ?? (typeof navigator === 'undefined' ? true : navigator.onLine)

export type FlushResult = { sent: number; pending: number; error: null | 'offline' | 'bad_pin' | 'unavailable' | 'network' }

/**
 * Send queued taps, oldest first. Sent (201) and rejected-as-invalid (400) taps leave the queue; on a wrong PIN, a
 * missing server feature or a network error the rest stay queued for the next try. Never throws.
 */
export async function flushCounterTaps(store: KeyValueStore, pin: string, net: Net = {}): Promise<FlushResult> {
  const queue = pendingTaps(store)
  if (!queue.length) return { sent: 0, pending: 0, error: null }
  if (!isOnline(net)) return { sent: 0, pending: queue.length, error: 'offline' }
  let sent = 0
  let error: FlushResult['error'] = null
  for (const q of queue) {
    let status: number
    try {
      const res = await timed(COUNTER_ENDPOINT, { method: 'POST', headers: { 'content-type': 'application/json', 'x-counter-pin': pin }, body: JSON.stringify(q) }, net)
      status = res.status
    } catch {
      error = 'network'
      break
    }
    if (status === 401) {
      error = 'bad_pin'
      break
    }
    if (status === 503 || status === 405 || status === 404) {
      error = 'unavailable'
      break
    }
    if (status >= 500) {
      error = 'network'
      break
    }
    if (status === 201 || status === 200) sent++
    // 201 sent, other 4xx invalid: drop it either way (an invalid tap would never succeed).
    // A newer tap for the same outlet + key may have been recorded meanwhile: re-read and drop only this entry.
    const latest = pendingTaps(store).filter((x) => !(x.outletId === q.outletId && x.key === q.key && x.tappedAt === q.tappedAt))
    store.setItem(COUNTER_QUEUE_KEY, JSON.stringify(latest))
  }
  return { sent, pending: pendingTaps(store).length, error }
}

/** Counter taps from every device (GET /api/stock/tap) as StockRows; null when offline or unavailable. */
export async function fetchCounterTaps(net: Net & { outletId?: string } = {}): Promise<StockRow[] | null> {
  if (!isOnline(net)) return null
  try {
    const q = net.outletId ? `?outletId=${encodeURIComponent(net.outletId)}` : ''
    const res = await timed(COUNTER_ENDPOINT + q, { method: 'GET' }, net)
    if (!res.ok) return null
    const body = (await res.json()) as { taps?: unknown }
    if (!Array.isArray(body.taps)) return null
    return body.taps
      .filter((t): t is { outletId: string; key: string; status: QueuedTap['status']; ts: string } => {
        const r = t as Record<string, unknown> | null
        return !!r && typeof r.outletId === 'string' && typeof r.key === 'string' && typeof r.ts === 'string' && !Number.isNaN(Date.parse(r.ts)) && (r.status === 'in_stock' || r.status === 'out_of_stock')
      })
      .map(toRow)
  } catch {
    return null
  }
}

/** Merge this device's rows with remote rows: one row per outlet + key, the newest wins. */
export function mergeCounterRows(local: readonly StockRow[], remote: readonly StockRow[]): StockRow[] {
  const best = new Map<string, StockRow>()
  for (const r of [...remote, ...local]) {
    const id = `${r.outletId}|${r.key}`
    const prev = best.get(id)
    if (!prev || Date.parse(r.lastUpdatedAt ?? '') > Date.parse(prev.lastUpdatedAt ?? '')) best.set(id, r)
  }
  return [...best.values()]
}

export const COUNTER_REMOTE_KEY = 'ds.counterRemote'

/** Keep the last successful GET /api/stock/tap result, so the plan has it offline too. */
export function cacheRemoteRows(store: KeyValueStore, rows: readonly StockRow[]): void {
  store.setItem(COUNTER_REMOTE_KEY, JSON.stringify(rows.slice(0, 2000)))
}

/** All counter rows this device knows: its own taps + the last fetched remote taps, newest per outlet + key. */
export function counterStock(store: KeyValueStore): StockRow[] {
  return mergeCounterRows(localCounterRows(store), readList(store, COUNTER_REMOTE_KEY, isRow))
}
