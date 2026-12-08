// Live stock client (issue #38, docs/PLAN.md §6.10, §7.5). Owner: Manoj.
//
// GET /api/stock (outlet sheets via Google Sheets API, server-side) with a 4 s timeout. A good answer is cached in
// localStorage['ds.stock'] with its fetchedAt, so the plan has the last sheet rows offline too. Offline, on a timeout
// or any error the cache stays as it was (and with no cache, the bundle's demo stock is all there is). Never throws.
// Only outlet-sheet rows are accepted from the server, with the data source it sent ('sample_sheet' = Demo tag,
// 'live_sheet' = a real outlet's sheet); nothing is relabelled here.

import type { CompositionKey, StockRow } from '@/core/types'
import type { KeyValueStore } from './counterTaps'

export const STOCK_CACHE_KEY = 'ds.stock'
export const STOCK_ENDPOINT = '/api/stock'
export const STOCK_TIMEOUT_MS = 4000
export const MAX_LIVE_ROWS = 5000

export interface LiveStock {
  /** When the server read the sheets (ISO). */
  fetchedAt: string
  rows: StockRow[]
}

interface Net {
  fetchImpl?: typeof fetch
  timeoutMs?: number
  online?: boolean
}

const isSheetRow = (x: unknown): x is StockRow => {
  const r = x as Record<string, unknown> | null
  return (
    !!r && typeof r.outletId === 'string' && typeof r.key === 'string' && r.key.includes('|') &&
    (r.status === 'in_stock' || r.status === 'out_of_stock') &&
    typeof r.lastUpdatedAt === 'string' && !Number.isNaN(Date.parse(r.lastUpdatedAt)) &&
    r.verificationSource === 'outlet_sheet' && (r.dataSource === 'sample_sheet' || r.dataSource === 'live_sheet')
  )
}
const clean = (r: StockRow): StockRow => ({
  outletId: r.outletId, key: r.key as CompositionKey, status: r.status, lastUpdatedAt: r.lastUpdatedAt, verificationSource: 'outlet_sheet', dataSource: r.dataSource,
})

/** A /api/stock body (or the cache) -> LiveStock, or null if it is not one. */
export function parseLiveStock(body: unknown): LiveStock | null {
  const b = body as { fetchedAt?: unknown; rows?: unknown } | null
  if (!b || typeof b.fetchedAt !== 'string' || Number.isNaN(Date.parse(b.fetchedAt)) || !Array.isArray(b.rows)) return null
  return { fetchedAt: b.fetchedAt, rows: b.rows.filter(isSheetRow).slice(0, MAX_LIVE_ROWS).map(clean) }
}

/** The last good /api/stock answer on this device, or null. */
export function cachedLiveStock(store: KeyValueStore): LiveStock | null {
  try {
    return parseLiveStock(JSON.parse(store.getItem(STOCK_CACHE_KEY) ?? 'null'))
  } catch {
    return null
  }
}

/** Cached sheet rows for the stock merge ([] when none). */
export function liveStockRows(store: KeyValueStore): StockRow[] {
  return cachedLiveStock(store)?.rows ?? []
}

/**
 * Fetch /api/stock and cache it. Returns the fresh LiveStock, or null when offline / unavailable / timed out (the
 * cache is then left untouched; use `cachedLiveStock`). Never throws.
 */
export async function refreshLiveStock(store: KeyValueStore, net: Net = {}): Promise<LiveStock | null> {
  const online = net.online ?? (typeof navigator === 'undefined' ? true : navigator.onLine)
  if (!online) return null
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), net.timeoutMs ?? STOCK_TIMEOUT_MS)
  try {
    const res = await (net.fetchImpl ?? fetch)(STOCK_ENDPOINT, { method: 'GET', signal: controller.signal })
    if (res.status !== 200) return null
    const body: unknown = await res.json()
    const fresh = parseLiveStock(body)
    if (!fresh) return null
    // Partial answer: for a sheet that failed this time, keep the rows we already had for that outlet.
    const failed = new Set(
      (Array.isArray((body as { sources?: unknown }).sources) ? ((body as { sources: unknown[] }).sources) : [])
        .filter((x): x is { outletId: string; ok: false } => !!x && typeof (x as { outletId?: unknown }).outletId === 'string' && (x as { ok?: unknown }).ok === false)
        .map((x) => x.outletId),
    )
    const kept = failed.size ? liveStockRows(store).filter((r) => failed.has(r.outletId)) : []
    const live: LiveStock = { fetchedAt: fresh.fetchedAt, rows: [...fresh.rows, ...kept].slice(0, MAX_LIVE_ROWS) }
    try {
      store.setItem(STOCK_CACHE_KEY, JSON.stringify(live))
    } catch {
      /* storage full: still return the fresh rows for this session */
    }
    return live
  } catch {
    return null
  } finally {
    clearTimeout(timer)
  }
}
