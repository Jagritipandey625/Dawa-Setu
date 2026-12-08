import { describe, expect, it } from 'vitest'
import { aggregate, record, SIGNALS_STORAGE_KEY, type KeyValueStore } from '@/core/signals'
import type { CompositionKey, PatientSignal } from '@/core/types'
import {
  cachedSignalCounts, fetchRemoteSignals, fetchSignalCounts, flushSignals, liveSignals, pendingSignals,
  SIGNAL_BATCH, SIGNAL_ENDPOINT, unsyncedSignals,
} from './signalsSync'

const NOW = new Date('2026-12-09T07:30:00.000Z')
const K = 'telmisartan:40:mg|tablet|IR' as CompositionKey
const K2 = 'metformin:500:mg|tablet|SR' as CompositionKey
const FAC = 'govt_osm_way_212503396'
const H = 3_600_000
const ago = (h: number) => new Date(NOW.getTime() - h * H)
const FIVE = ['facilityId', 'key', 'source', 'status', 'ts']

function memStore(): KeyValueStore & { data: Map<string, string> } {
  const data = new Map<string, string>()
  return { data, getItem: (k) => data.get(k) ?? null, setItem: (k, v) => void data.set(k, v) }
}

type Call = { url: string; method: string; body: unknown }
/** A fake server: `respond` decides the status for each POST body; GETs return `getBody`. */
function fakeFetch(respond: (body: PatientSignal[]) => number = () => 201, getBody: unknown = {}) {
  const calls: Call[] = []
  const impl = (async (url: string, init?: RequestInit) => {
    const method = init?.method ?? 'GET'
    const body = init?.body ? JSON.parse(String(init.body)) : undefined
    calls.push({ url, method, body })
    if (method === 'POST') return new Response('{}', { status: respond(body as PatientSignal[]) })
    return new Response(JSON.stringify(getBody), { status: 200 })
  }) as unknown as typeof fetch
  return { calls, impl }
}

describe('flushSignals (T30 client shape, sent once)', () => {
  it('sends exactly the five fields and marks them synced; a second flush sends nothing', async () => {
    const store = memStore()
    record(store, { facilityId: FAC, key: K, status: 'not_given', now: ago(1) })
    record(store, { facilityId: FAC, key: K2, status: 'got', now: ago(0.5) })
    // something else wrote an extra field into storage: it must never be sent
    const raw = JSON.parse(store.getItem(SIGNALS_STORAGE_KEY)!)
    raw[0].deviceId = 'abc'
    store.setItem(SIGNALS_STORAGE_KEY, JSON.stringify(raw))

    const f = fakeFetch()
    expect(await flushSignals(store, { fetchImpl: f.impl, online: true, now: NOW })).toEqual({ sent: 2, pending: 0, error: null })
    expect(f.calls).toHaveLength(1)
    expect(f.calls[0]!.url).toBe(SIGNAL_ENDPOINT)
    const sent = f.calls[0]!.body as Record<string, unknown>[]
    expect(sent).toHaveLength(2)
    for (const s of sent) expect(Object.keys(s).sort()).toEqual(FIVE)
    expect(sent[0]).toMatchObject({ facilityId: FAC, key: K, status: 'not_given', source: 'patient_tap', ts: ago(1).toISOString() })

    expect(await flushSignals(store, { fetchImpl: f.impl, online: true, now: NOW })).toEqual({ sent: 0, pending: 0, error: null })
    expect(f.calls).toHaveLength(1)
    expect(unsyncedSignals(store)).toEqual([])
  })

  it('offline: sends nothing, keeps the queue; back online the taps are sent once', async () => {
    const store = memStore()
    record(store, { facilityId: FAC, key: K, status: 'not_given', now: ago(2) })
    const f = fakeFetch()
    expect(await flushSignals(store, { fetchImpl: f.impl, online: false, now: NOW })).toEqual({ sent: 0, pending: 1, error: 'offline' })
    expect(f.calls).toHaveLength(0)
    expect(pendingSignals(store, NOW)).toHaveLength(1)
    await flushSignals(store, { fetchImpl: f.impl, online: true, now: NOW })
    await flushSignals(store, { fetchImpl: f.impl, online: true, now: NOW })
    expect(f.calls).toHaveLength(1)
  })

  it('network error, timeout, 429 and 503 keep the signals queued and never throw', async () => {
    const store = memStore()
    record(store, { facilityId: FAC, key: K, status: 'not_given', now: ago(1) })
    const boom = (async () => { throw new TypeError('Failed to fetch') }) as unknown as typeof fetch
    expect(await flushSignals(store, { fetchImpl: boom, online: true, now: NOW })).toEqual({ sent: 0, pending: 1, error: 'network' })
    const hang = ((_u: string, init?: RequestInit) =>
      new Promise((_r, reject) => init?.signal?.addEventListener('abort', () => reject(new DOMException('aborted', 'AbortError'))))) as unknown as typeof fetch
    expect(await flushSignals(store, { fetchImpl: hang, timeoutMs: 10, online: true, now: NOW })).toEqual({ sent: 0, pending: 1, error: 'network' })
    expect((await flushSignals(store, { fetchImpl: fakeFetch(() => 429).impl, online: true, now: NOW })).error).toBe('rate_limited')
    expect((await flushSignals(store, { fetchImpl: fakeFetch(() => 503).impl, online: true, now: NOW })).error).toBe('unavailable')
    expect(pendingSignals(store, NOW)).toHaveLength(1)
  })

  it('a rejected batch is retried one by one: good signals are sent, the bad one is dropped', async () => {
    const store = memStore()
    record(store, { facilityId: FAC, key: K, status: 'not_given', now: ago(3) })
    record(store, { facilityId: 'x', key: K, status: 'not_given', now: ago(2) }) // server rejects this facility id
    record(store, { facilityId: FAC, key: K2, status: 'got', now: ago(1) })
    const f = fakeFetch((body) => (body.some((s) => s.facilityId === 'x') ? 400 : 201))
    expect(await flushSignals(store, { fetchImpl: f.impl, online: true, now: NOW })).toEqual({ sent: 2, pending: 0, error: null })
    expect(f.calls).toHaveLength(4) // batch + 3 singles
    expect(await flushSignals(store, { fetchImpl: f.impl, online: true, now: NOW })).toEqual({ sent: 0, pending: 0, error: null })
  })

  it('sends in batches, oldest first, and skips signals too old for the server', async () => {
    const store = memStore()
    for (let i = SIGNAL_BATCH + 4; i > 0; i--) record(store, { facilityId: FAC, key: K, status: 'got', now: ago(i) })
    record(store, { facilityId: FAC, key: K2, status: 'got', now: ago(24 * 20) }) // 20 days old
    const f = fakeFetch()
    expect(await flushSignals(store, { fetchImpl: f.impl, online: true, now: NOW })).toEqual({ sent: SIGNAL_BATCH + 4, pending: 0, error: null })
    expect(f.calls.map((c) => (c.body as unknown[]).length)).toEqual([SIGNAL_BATCH, 4])
    expect((f.calls[0]!.body as PatientSignal[])[0]!.ts).toBe(ago(SIGNAL_BATCH + 4).toISOString())
    expect(JSON.stringify(f.calls)).not.toContain(K2)
  })

  it('a tap recorded while a flush runs stays queued; concurrent flushes share one run', async () => {
    const store = memStore()
    record(store, { facilityId: FAC, key: K, status: 'not_given', now: ago(1) })
    let calls = 0
    const impl = (async () => {
      calls++
      record(store, { facilityId: FAC, key: K2, status: 'not_given', now: ago(0.1) })
      return new Response('{}', { status: 201 })
    }) as unknown as typeof fetch
    const [a, b] = await Promise.all([
      flushSignals(store, { fetchImpl: impl, online: true, now: NOW }),
      flushSignals(store, { fetchImpl: impl, online: true, now: NOW }),
    ])
    expect(a).toBe(b)
    expect(calls).toBe(1)
    expect(a).toEqual({ sent: 1, pending: 1, error: null })
    expect(unsyncedSignals(store).map((s) => s.key)).toEqual([K2])
  })
})

describe('remote counts and signals', () => {
  const count = { facilityId: FAC, key: K, notGiven: 3, got: 1, last: ago(1).toISOString() }

  it('fetchSignalCounts returns clean rows, caches them per window, and is null offline', async () => {
    const store = memStore()
    const f = fakeFetch(undefined, { days: 7, counts: [count, { facilityId: FAC, key: K2, notGiven: -1, got: 0, last: 'x' }, { ...count, extra: 1 }] })
    const rows = await fetchSignalCounts(store, { fetchImpl: f.impl, online: true, now: NOW, facilityId: FAC })
    expect(rows).toEqual([count, count])
    expect(f.calls[0]!.url).toBe(`${SIGNAL_ENDPOINT}?days=7&facilityId=${FAC}`)
    expect(cachedSignalCounts(store, 7, FAC)).toEqual({ fetchedAt: NOW.toISOString(), counts: [count, count] })
    expect(cachedSignalCounts(store, 14)).toBeNull()
    expect(await fetchSignalCounts(store, { fetchImpl: f.impl, online: false })).toBeNull()
    const bad = (async () => new Response('nope', { status: 503 })) as unknown as typeof fetch
    expect(await fetchSignalCounts(store, { fetchImpl: bad, online: true, days: 14 })).toBeNull()
    expect(cachedSignalCounts(store, 7, FAC)?.counts).toHaveLength(2)
  })

  it('aggregate(seed, unsynced, remote) counts a synced tap once', async () => {
    const store = memStore()
    record(store, { facilityId: FAC, key: K, status: 'not_given', now: ago(1) })
    await flushSignals(store, { fetchImpl: fakeFetch().impl, online: true, now: NOW })
    record(store, { facilityId: FAC, key: K, status: 'not_given', now: ago(0.5) }) // not sent yet
    const remote = [{ facilityId: FAC, key: K, notGiven: 1, got: 0, last: ago(1).toISOString() }] // the synced one
    expect(aggregate([], unsyncedSignals(store), remote, NOW)[0]).toMatchObject({ notGiven: 2, last: ago(0.5).toISOString() })
  })

  it('fetchRemoteSignals caches five-field signals; liveSignals merges them with this phone, once each', async () => {
    const store = memStore()
    const mine = record(store, { facilityId: FAC, key: K, status: 'not_given', now: ago(1) })
    const other: PatientSignal = { facilityId: FAC, key: K, status: 'got', ts: ago(2).toISOString(), source: 'patient_tap' }
    const f = fakeFetch(undefined, { hours: 72, signals: [mine, { ...other, ip: '1.2.3.4' }, { junk: true }] })
    const got = await fetchRemoteSignals(store, { fetchImpl: f.impl, online: true })
    expect(got).toEqual([mine, other])
    expect(f.calls[0]!.url).toBe(`${SIGNAL_ENDPOINT}?view=signals&hours=72`)
    const live = liveSignals(store)
    expect(live).toHaveLength(2)
    for (const s of live) expect(Object.keys(s).sort()).toEqual(FIVE)
    expect(await fetchRemoteSignals(store, { fetchImpl: f.impl, online: false })).toBeNull()
    expect(liveSignals(store)).toHaveLength(2)
  })
})
