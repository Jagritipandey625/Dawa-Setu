import { describe, expect, it } from 'vitest'
import type { KVLike } from './counterTap'
import {
  allow, createSignalState, handleSignal, LIST_CACHE_MS, MAX_BATCH, MAX_DAYS, parseSignal, parseSignalBody,
  RATE_LIMIT_PER_MIN, SIGNAL_TTL_SECONDS, signalFromMetadata,
} from './signal'

const NOW = new Date('2026-12-09T07:30:00.000Z')
const K = 'telmisartan:40:mg|tablet|IR'
const K2 = 'metformin:500:mg|tablet|SR'
const FAC = 'govt_osm_way_212503396'
const FAC2 = 'govt_osm_node_99887766'
const H = 3_600_000
const at = (hoursAgo: number) => new Date(NOW.getTime() - hoursAgo * H).toISOString()
const sig = (over: Record<string, unknown> = {}) => ({ facilityId: FAC, key: K, status: 'not_given', ts: at(1), source: 'patient_tap', ...over })
const FIVE = ['facilityId', 'key', 'source', 'status', 'ts']

function memoryKV() {
  const data = new Map<string, { value: string; ttl?: number; metadata?: unknown }>()
  const kv: KVLike & { data: typeof data; lists: number } = {
    data,
    lists: 0,
    async put(key, value, opts) {
      data.set(key, { value, ttl: opts?.expirationTtl, metadata: opts?.metadata })
    },
    async list({ prefix, cursor, limit = 1000 }) {
      kv.lists++
      const names = [...data.keys()].filter((k) => k.startsWith(prefix)).sort()
      const start = cursor ? Number(cursor) : 0
      const page = names.slice(start, start + limit)
      const done = start + limit >= names.length
      return { keys: page.map((name) => ({ name, metadata: data.get(name)!.metadata })), list_complete: done, ...(done ? {} : { cursor: String(start + limit) }) }
    },
  }
  return kv
}
const post = (body: unknown, ip = '203.0.113.7') =>
  new Request('https://app.test/api/signal', { method: 'POST', headers: { 'cf-connecting-ip': ip }, body: typeof body === 'string' ? body : JSON.stringify(body) })
const get = (q = '') => new Request(`https://app.test/api/signal${q}`)
const later = (ms: number) => new Date(NOW.getTime() + ms)

describe('parseSignal (T30: exactly the five fields)', () => {
  it('accepts a valid signal and clamps a future ts to the server clock', () => {
    expect(parseSignal(sig(), NOW)).toEqual(sig())
    expect(parseSignal(sig({ ts: '2026-12-10T00:00:00.000Z' }), NOW)).toEqual(sig({ ts: NOW.toISOString() }))
    expect(parseSignal(sig({ status: 'got', key: 'hydrochlorothiazide:12.5:mg+telmisartan:40:mg|tablet|IR' }), NOW)).not.toBeNull()
  })
  it('rejects extra fields, missing fields and malformed values', () => {
    const missing: Record<string, unknown> = sig()
    delete missing.source
    for (const bad of [
      null, [], 'x', 42, missing, sig({ deviceId: 'abc' }), sig({ ip: '1.2.3.4' }), sig({ name: 'Ramesh' }),
      sig({ facilityId: 'a b' }), sig({ facilityId: 'x' }), sig({ key: 'telma 40' }), sig({ key: 'telmisartan:40:mg|tablet|' }),
      sig({ status: 'in_stock' }), sig({ source: 'counter_tap' }), sig({ ts: 'yesterday' }), sig({ ts: 12345 }),
      sig({ ts: at(MAX_DAYS * 24 + 1) }),
    ]) expect(parseSignal(bad, NOW), JSON.stringify(bad)).toBeNull()
  })
  it('a body is one signal or a batch of 1..MAX_BATCH; one bad signal rejects the batch', () => {
    expect(parseSignalBody(sig(), NOW)).toHaveLength(1)
    expect(parseSignalBody([sig(), sig({ status: 'got' })], NOW)).toHaveLength(2)
    expect(parseSignalBody([], NOW)).toBe('bad_request')
    expect(parseSignalBody(Array.from({ length: MAX_BATCH + 1 }, () => sig()), NOW)).toBe('bad_request')
    expect(parseSignalBody([sig(), sig({ extra: 1 })], NOW)).toBe('bad_request')
  })
  it('signalFromMetadata keeps only well-formed signals, rebuilt with five fields', () => {
    expect(signalFromMetadata({ ...sig(), junk: 1 })).toEqual(sig())
    expect(signalFromMetadata(null)).toBeNull()
    expect(signalFromMetadata({ ...sig(), ts: 'nope' })).toBeNull()
    expect(signalFromMetadata({ ...sig(), status: 'x' })).toBeNull()
  })
})

describe('allow (in-memory rate limit)', () => {
  it('counts signals per client per minute and resets after the window', () => {
    const st = createSignalState()
    expect(allow(st, 'a', RATE_LIMIT_PER_MIN, 0)).toBe(true)
    expect(allow(st, 'a', 1, 1000)).toBe(false)
    expect(allow(st, 'b', 1, 1000)).toBe(true)
    expect(allow(st, 'a', 1, 60_000)).toBe(true)
  })
})

describe('handleSignal', () => {
  it('503 without KV; 405 for other methods', async () => {
    expect((await handleSignal(get(), {}, NOW, createSignalState())).status).toBe(503)
    const del = new Request('https://app.test/api/signal', { method: 'DELETE' })
    expect((await handleSignal(del, { DS_KV: memoryKV() }, NOW, createSignalState())).status).toBe(405)
  })

  it('POST stores exactly the five fields with a TTL and no IP; a retry is stored once', async () => {
    const kv = memoryKV()
    const st = createSignalState()
    const res = await handleSignal(post(sig()), { DS_KV: kv }, NOW, st)
    expect(res.status).toBe(201)
    expect(await res.json()).toEqual({ ok: true, stored: 1 })
    await handleSignal(post(sig()), { DS_KV: kv }, NOW, st)
    expect(kv.data.size).toBe(1)
    const [name, entry] = [...kv.data.entries()][0]!
    expect(name).toBe(`sig:${FAC}:${K}:${at(1)}:not_given`)
    expect(entry.ttl).toBe(SIGNAL_TTL_SECONDS)
    expect(Object.keys(JSON.parse(entry.value)).sort()).toEqual(FIVE)
    expect(Object.keys(entry.metadata as object).sort()).toEqual(FIVE)
    expect(JSON.stringify([...kv.data])).not.toContain('203.0.113.7')
  })

  it('POST rejects extra fields (400), unreadable JSON (400), oversized bodies (413) and stores nothing', async () => {
    const kv = memoryKV()
    const st = createSignalState()
    expect((await handleSignal(post(sig({ deviceId: 'abc' })), { DS_KV: kv }, NOW, st)).status).toBe(400)
    expect((await handleSignal(post('{nope'), { DS_KV: kv }, NOW, st)).status).toBe(400)
    expect((await handleSignal(post('x'.repeat(9000)), { DS_KV: kv }, NOW, st)).status).toBe(413)
    expect(kv.data.size).toBe(0)
  })

  it('POST is rate limited per IP (429) without storing the extra signals', async () => {
    const kv = memoryKV()
    const st = createSignalState()
    const batch = (n: number, start: number) =>
      Array.from({ length: n }, (_, i) => sig({ ts: new Date(NOW.getTime() - (start + i) * 1000).toISOString() }))
    for (let i = 0; i < RATE_LIMIT_PER_MIN / MAX_BATCH; i++) {
      expect((await handleSignal(post(batch(MAX_BATCH, i * MAX_BATCH)), { DS_KV: kv }, NOW, st)).status).toBe(201)
    }
    const res = await handleSignal(post(batch(1, 999)), { DS_KV: kv }, NOW, st)
    expect(res.status).toBe(429)
    expect(res.headers.get('retry-after')).toBe('60')
    expect(kv.data.size).toBe(RATE_LIMIT_PER_MIN)
    expect((await handleSignal(post(batch(1, 999), '198.51.100.1'), { DS_KV: kv }, NOW, st)).status).toBe(201)
  })

  it('GET aggregates counts per facility x key over the window, filtered by facilityId', async () => {
    const kv = memoryKV()
    const st = createSignalState()
    await handleSignal(post([
      sig({ ts: at(1) }), sig({ ts: at(2) }), sig({ ts: at(3), status: 'got' }),
      sig({ key: K2, ts: at(5) }), sig({ facilityId: FAC2, ts: at(0.5) }),
      sig({ ts: at(24 * 10) }), // outside 7 days, inside 14
    ]), { DS_KV: kv }, NOW, st)
    const body = await (await handleSignal(get(), { DS_KV: kv }, NOW, st)).json()
    expect(body.days).toBe(7)
    expect(body.counts).toEqual([
      { facilityId: FAC, key: K, notGiven: 2, got: 1, last: at(1) },
      { facilityId: FAC2, key: K, notGiven: 1, got: 0, last: at(0.5) },
      { facilityId: FAC, key: K2, notGiven: 1, got: 0, last: at(5) },
    ])
    const fortnight = await (await handleSignal(get('?days=14'), { DS_KV: kv }, NOW, st)).json()
    expect(fortnight.counts[0]).toMatchObject({ facilityId: FAC, key: K, notGiven: 3 })
    const one = await (await handleSignal(get(`?facilityId=${FAC2}`), { DS_KV: kv }, NOW, st)).json()
    expect(one.counts).toEqual([{ facilityId: FAC2, key: K, notGiven: 1, got: 0, last: at(0.5) }])
  })

  it('GET view=signals returns recent five-field signals newest first', async () => {
    const kv = memoryKV()
    const st = createSignalState()
    await handleSignal(post([sig({ ts: at(1) }), sig({ ts: at(80), status: 'got' }), sig({ ts: at(10), status: 'got' })]), { DS_KV: kv }, NOW, st)
    const body = await (await handleSignal(get('?view=signals'), { DS_KV: kv }, NOW, st)).json()
    expect(body.hours).toBe(72)
    expect(body.signals).toEqual([sig({ ts: at(1) }), sig({ ts: at(10), status: 'got' })])
    const wide = await (await handleSignal(get('?view=signals&hours=168'), { DS_KV: kv }, NOW, st)).json()
    expect(wide.signals).toHaveLength(3)
  })

  it('GET rejects bad parameters', async () => {
    const kv = memoryKV()
    for (const q of ['?days=0', '?days=15', '?days=abc', '?facilityId=a%20b', '?view=raw', '?view=signals&hours=0', '?view=signals&hours=999']) {
      expect((await handleSignal(get(q), { DS_KV: kv }, NOW, createSignalState())).status, q).toBe(400)
    }
  })

  it('reuses one KV listing for a few seconds, and a POST refreshes it', async () => {
    const kv = memoryKV()
    const st = createSignalState()
    await handleSignal(get(), { DS_KV: kv }, NOW, st)
    await handleSignal(get('?days=14'), { DS_KV: kv }, later(1000), st)
    expect(kv.lists).toBe(1)
    await handleSignal(post(sig()), { DS_KV: kv }, NOW, st)
    const body = await (await handleSignal(get(), { DS_KV: kv }, later(2000), st)).json()
    expect(kv.lists).toBe(2)
    expect(body.counts).toHaveLength(1)
    await handleSignal(get(), { DS_KV: kv }, later(2000 + LIST_CACHE_MS), st)
    expect(kv.lists).toBe(3)
  })

  it('pages through KV listings', async () => {
    const kv = memoryKV()
    for (let i = 0; i < 1500; i++) {
      const s = sig({ ts: new Date(NOW.getTime() - i * 1000).toISOString() })
      await kv.put(`sig:${String(i).padStart(4, '0')}`, JSON.stringify(s), { metadata: s })
    }
    const body = await (await handleSignal(get(), { DS_KV: kv }, NOW, createSignalState())).json()
    expect(body.counts[0].notGiven).toBe(1500)
  })
})
