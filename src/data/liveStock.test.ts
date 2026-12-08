import { describe, expect, it, vi } from 'vitest'
import type { CompositionKey, StockRow } from '@/core/types'
import type { KeyValueStore } from './counterTaps'
import { cachedLiveStock, liveStockRows, parseLiveStock, refreshLiveStock, STOCK_CACHE_KEY, STOCK_ENDPOINT } from './liveStock'

const K = 'telmisartan:40:mg|tablet|IR' as CompositionKey
const AT = '2026-12-09T06:00:00.000Z'
const store = (): KeyValueStore & { m: Map<string, string> } => {
  const m = new Map<string, string>()
  return { m, getItem: (k) => m.get(k) ?? null, setItem: (k, v) => void m.set(k, v) }
}
const sheetRow = (over: Partial<StockRow> = {}): StockRow => ({
  outletId: 'ja_PMBJK03980', key: K, status: 'in_stock', lastUpdatedAt: '2026-12-09T04:30:00.000Z', verificationSource: 'outlet_sheet', dataSource: 'sample_sheet', ...over,
})
const reply = (status: number, body: unknown = {}) => vi.fn(async () => new Response(JSON.stringify(body), { status }))

describe('parseLiveStock', () => {
  it('keeps only outlet-sheet rows with a sheet data source and a readable time; never relabels', () => {
    const good = sheetRow()
    const live = sheetRow({ outletId: 'pvt_9', dataSource: 'live_sheet' })
    const out = parseLiveStock({
      fetchedAt: AT,
      rows: [good, live, { ...good, extra: 'x' }, sheetRow({ verificationSource: 'counter_tap' }), sheetRow({ dataSource: 'simulated' }), sheetRow({ lastUpdatedAt: null }), sheetRow({ lastUpdatedAt: 'soon' }), sheetRow({ key: 'telma' as CompositionKey }), null, 'x'],
    })
    expect(out).toEqual({ fetchedAt: AT, rows: [good, live, good] })
    expect(parseLiveStock({ rows: [] })).toBeNull()
    expect(parseLiveStock(null)).toBeNull()
  })
})

describe('refreshLiveStock (#38)', () => {
  it('GETs /api/stock and caches the answer in ds.stock', async () => {
    const s = store()
    const f = reply(200, { fetchedAt: AT, rows: [sheetRow()], dropped: 0, sources: [] })
    const live = await refreshLiveStock(s, { fetchImpl: f as unknown as typeof fetch, online: true })
    expect(f).toHaveBeenCalledWith(STOCK_ENDPOINT, expect.objectContaining({ method: 'GET' }))
    expect(live).toEqual({ fetchedAt: AT, rows: [sheetRow()] })
    expect(cachedLiveStock(s)).toEqual(live)
    expect(liveStockRows(s)).toEqual([sheetRow()])
    expect(s.m.has(STOCK_CACHE_KEY)).toBe(true)
  })

  it('offline, 503, 502, bad body, network error or timeout -> null; the cache is left as it was', async () => {
    const s = store()
    const cached = { fetchedAt: AT, rows: [sheetRow()] }
    s.setItem(STOCK_CACHE_KEY, JSON.stringify(cached))
    const never = vi.fn()
    expect(await refreshLiveStock(s, { fetchImpl: never as unknown as typeof fetch, online: false })).toBeNull()
    expect(never).not.toHaveBeenCalled()
    for (const f of [reply(503, { error: 'stock_unavailable' }), reply(502, { error: 'upstream_error' }), reply(200, { nope: 1 }), vi.fn(async () => { throw new TypeError('down') })])
      expect(await refreshLiveStock(s, { fetchImpl: f as unknown as typeof fetch, online: true })).toBeNull()
    const hang = vi.fn((_u: string, init?: RequestInit) => new Promise((_, reject) => init?.signal?.addEventListener('abort', () => reject(new DOMException('aborted', 'AbortError')))))
    expect(await refreshLiveStock(s, { fetchImpl: hang as unknown as typeof fetch, online: true, timeoutMs: 20 })).toBeNull()
    expect(cachedLiveStock(s)).toEqual(cached)
  })

  it('partial answer: keeps the cached rows of an outlet whose sheet failed this time', async () => {
    const s = store()
    const oldDdc = sheetRow({ outletId: 'govt_1', status: 'out_of_stock' })
    const oldJa = sheetRow({ lastUpdatedAt: '2026-12-09T01:00:00.000Z' })
    s.setItem(STOCK_CACHE_KEY, JSON.stringify({ fetchedAt: '2026-12-09T05:00:00.000Z', rows: [oldJa, oldDdc] }))
    const newJa = sheetRow()
    const f = reply(200, { fetchedAt: AT, rows: [newJa], sources: [{ outletId: 'ja_PMBJK03980', ok: true }, { outletId: 'govt_1', ok: false, error: 'timeout' }] })
    const live = await refreshLiveStock(s, { fetchImpl: f as unknown as typeof fetch, online: true })
    expect(live?.rows).toEqual([newJa, oldDdc])
    expect(liveStockRows(s)).toEqual([newJa, oldDdc])
  })

  it('an unreadable cache reads as no cache', () => {
    const s = store()
    s.setItem(STOCK_CACHE_KEY, '{broken')
    expect(cachedLiveStock(s)).toBeNull()
    expect(liveStockRows(s)).toEqual([])
  })
})
