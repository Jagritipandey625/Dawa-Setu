import { describe, expect, it, vi } from 'vitest'
import type { CompositionKey } from '@/core/types'
import {
  COUNTER_QUEUE_KEY, fetchCounterTaps, flushCounterTaps, localCounterRows, mergeCounterRows, pendingTaps, recordCounterTap, toRow, undoCounterTap,
  type KeyValueStore,
} from './counterTaps'

const NOW = new Date('2026-12-09T07:30:00.000Z')
const K = 'telmisartan:40:mg|tablet|IR' as CompositionKey
const K2 = 'amlodipine_besilate:5:mg|tablet|IR' as CompositionKey
const OUT = 'govt_osm_way_212503396'
const store = (): KeyValueStore & { m: Map<string, string> } => {
  const m = new Map<string, string>()
  return { m, getItem: (k) => m.get(k) ?? null, setItem: (k, v) => void m.set(k, v) }
}
const reply = (status: number, body: unknown = {}) => vi.fn(async () => new Response(JSON.stringify(body), { status }))

describe('recordCounterTap', () => {
  it('saves a VERIFIED counter row at once and queues it; a second tap replaces the first', () => {
    const s = store()
    recordCounterTap(s, { outletId: OUT, key: K, status: 'in_stock', now: NOW })
    const later = new Date(NOW.getTime() + 60_000)
    const row = recordCounterTap(s, { outletId: OUT, key: K, status: 'out_of_stock', now: later })
    expect(row).toEqual({ outletId: OUT, key: K, status: 'out_of_stock', lastUpdatedAt: later.toISOString(), verificationSource: 'counter_tap', dataSource: 'counter_mode' })
    expect(localCounterRows(s)).toEqual([row])
    expect(pendingTaps(s)).toEqual([{ outletId: OUT, key: K, status: 'out_of_stock', tappedAt: later.toISOString() }])
  })

  it('undo removes an unsent tap; returns false once it was sent', () => {
    const s = store()
    recordCounterTap(s, { outletId: OUT, key: K, status: 'in_stock', now: NOW })
    expect(undoCounterTap(s, OUT, K)).toBe(true)
    expect(localCounterRows(s)).toEqual([])
    expect(pendingTaps(s)).toEqual([])
    expect(undoCounterTap(s, OUT, K)).toBe(false)
  })

  it('survives a corrupted store', () => {
    const s = store()
    s.setItem(COUNTER_QUEUE_KEY, '{not json')
    expect(pendingTaps(s)).toEqual([])
    s.setItem(COUNTER_QUEUE_KEY, JSON.stringify([{ outletId: 1 }, 'x']))
    expect(pendingTaps(s)).toEqual([])
  })
})

describe('flushCounterTaps', () => {
  it('offline: nothing is sent, the tap stays queued ("will send when online")', async () => {
    const s = store()
    recordCounterTap(s, { outletId: OUT, key: K, status: 'in_stock', now: NOW })
    const f = vi.fn()
    expect(await flushCounterTaps(s, '2468', { fetchImpl: f, online: false })).toEqual({ sent: 0, pending: 1, error: 'offline' })
    expect(f).not.toHaveBeenCalled()
  })

  it('sends each queued tap once with the PIN header and its real tap time', async () => {
    const s = store()
    recordCounterTap(s, { outletId: OUT, key: K, status: 'in_stock', now: NOW })
    recordCounterTap(s, { outletId: OUT, key: K2, status: 'out_of_stock', now: NOW })
    const f = reply(201)
    expect(await flushCounterTaps(s, '2468', { fetchImpl: f, online: true })).toEqual({ sent: 2, pending: 0, error: null })
    const [url, init] = f.mock.calls[0] as unknown as [string, RequestInit]
    expect(url).toBe('/api/stock/tap')
    expect((init.headers as Record<string, string>)['x-counter-pin']).toBe('2468')
    expect(JSON.parse(init.body as string)).toEqual({ outletId: OUT, key: K, status: 'in_stock', tappedAt: NOW.toISOString() })
    expect(await flushCounterTaps(s, '2468', { fetchImpl: f, online: true })).toEqual({ sent: 0, pending: 0, error: null })
    expect(f).toHaveBeenCalledTimes(2)
  })

  it('keeps the queue on a wrong PIN, a missing server feature or a network error; drops invalid taps', async () => {
    const s = store()
    recordCounterTap(s, { outletId: OUT, key: K, status: 'in_stock', now: NOW })
    expect(await flushCounterTaps(s, 'bad', { fetchImpl: reply(401), online: true })).toMatchObject({ pending: 1, error: 'bad_pin' })
    expect(await flushCounterTaps(s, '2468', { fetchImpl: reply(503), online: true })).toMatchObject({ pending: 1, error: 'unavailable' })
    expect(await flushCounterTaps(s, '2468', { fetchImpl: reply(500), online: true })).toMatchObject({ pending: 1, error: 'network' })
    expect(await flushCounterTaps(s, '2468', { fetchImpl: vi.fn(async () => { throw new TypeError('net') }), online: true })).toMatchObject({ pending: 1, error: 'network' })
    expect(await flushCounterTaps(s, '2468', { fetchImpl: reply(400), online: true })).toEqual({ sent: 0, pending: 0, error: null })
  })
})

describe('fetchCounterTaps + mergeCounterRows (two-device view)', () => {
  it('maps remote taps to counter rows; null when offline or on errors; drops malformed taps', async () => {
    const t = { outletId: OUT, key: K, status: 'in_stock', ts: NOW.toISOString(), source: 'counter_tap' }
    const f = reply(200, { taps: [t, { outletId: OUT, key: K, status: 'x', ts: 'y' }] })
    expect(await fetchCounterTaps({ fetchImpl: f, online: true, outletId: OUT })).toEqual([toRow(t as never)])
    expect((f.mock.calls[0] as unknown as [string])[0]).toBe(`/api/stock/tap?outletId=${OUT}`)
    expect(await fetchCounterTaps({ online: false })).toBeNull()
    expect(await fetchCounterTaps({ fetchImpl: reply(503), online: true })).toBeNull()
    expect(await fetchCounterTaps({ fetchImpl: reply(200, { nope: 1 }), online: true })).toBeNull()
    expect(await fetchCounterTaps({ fetchImpl: vi.fn(async () => { throw new Error('x') }), online: true })).toBeNull()
  })

  it('one row per outlet + key, newest wins (local or remote)', () => {
    const a = toRow({ outletId: OUT, key: K, status: 'in_stock', ts: '2026-12-09T07:00:00.000Z' })
    const b = toRow({ outletId: OUT, key: K, status: 'out_of_stock', ts: '2026-12-09T07:10:00.000Z' })
    const c = toRow({ outletId: OUT, key: K2, status: 'in_stock', ts: '2026-12-09T06:00:00.000Z' })
    expect(mergeCounterRows([a], [b, c])).toEqual([b, c])
    expect(mergeCounterRows([b], [a])).toEqual([b])
  })
})

describe('counterStock (plan input)', () => {
  it('merges this device with the cached remote taps; survives a bad cache', async () => {
    const { cacheRemoteRows, counterStock, COUNTER_REMOTE_KEY } = await import('./counterTaps')
    const s = store()
    const mine = recordCounterTap(s, { outletId: OUT, key: K, status: 'in_stock', now: NOW })
    const theirs = toRow({ outletId: 'ja_PMBJK03980', key: K, status: 'out_of_stock', ts: NOW.toISOString() })
    cacheRemoteRows(s, [theirs, toRow({ outletId: OUT, key: K, status: 'out_of_stock', ts: '2026-12-09T07:00:00.000Z' })])
    expect(counterStock(s)).toEqual([theirs, mine]) // the older remote row for OUT is replaced by this device's newer tap
    s.setItem(COUNTER_REMOTE_KEY, 'garbage')
    expect(counterStock(s)).toEqual([mine])
  })
})
