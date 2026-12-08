import { describe, expect, it } from 'vitest'
import { handleCounterTap, parseTap, tapFromMetadata, TAP_TTL_SECONDS, type KVLike } from './counterTap'

const NOW = new Date('2026-12-09T07:30:00.000Z')
const K = 'telmisartan:40:mg|tablet|IR'
const OUT = 'govt_osm_way_212503396'

function memoryKV(): KVLike & { data: Map<string, { value: string; ttl?: number; metadata?: unknown }> } {
  const data = new Map<string, { value: string; ttl?: number; metadata?: unknown }>()
  return {
    data,
    async put(key, value, opts) { data.set(key, { value, ttl: opts?.expirationTtl, metadata: opts?.metadata }) },
    async list({ prefix, cursor, limit = 1000 }) {
      const names = [...data.keys()].filter((k) => k.startsWith(prefix)).sort()
      const start = cursor ? Number(cursor) : 0
      const page = names.slice(start, start + limit)
      const done = start + limit >= names.length
      return { keys: page.map((name) => ({ name, metadata: data.get(name)!.metadata })), list_complete: done, ...(done ? {} : { cursor: String(start + limit) }) }
    },
  }
}
const post = (body: unknown, pin = '2468') =>
  new Request('https://app.test/api/stock/tap', { method: 'POST', headers: { 'x-counter-pin': pin }, body: typeof body === 'string' ? body : JSON.stringify(body) })
const get = (q = '') => new Request(`https://app.test/api/stock/tap${q}`)

describe('parseTap', () => {
  it('accepts a valid tap with server time; clamps tappedAt to [now - 7 d, now]', () => {
    expect(parseTap({ outletId: OUT, key: K, status: 'in_stock' }, NOW)).toEqual({ outletId: OUT, key: K, status: 'in_stock', ts: NOW.toISOString(), source: 'counter_tap' })
    expect(parseTap({ outletId: OUT, key: K, status: 'out_of_stock', tappedAt: '2026-12-09T06:00:00.000Z' }, NOW)).toMatchObject({ ts: '2026-12-09T06:00:00.000Z' })
    // a future tappedAt never makes a tap look fresher than the server clock
    expect(parseTap({ outletId: OUT, key: K, status: 'in_stock', tappedAt: '2026-12-10T00:00:00.000Z' }, NOW)).toMatchObject({ ts: NOW.toISOString() })
  })
  it('rejects extra fields, bad ids, bad keys, bad status and stale or unreadable tappedAt', () => {
    const ok = { outletId: OUT, key: K, status: 'in_stock' }
    for (const bad of [
      null, [], 'x', { ...ok, name: 'Ramesh' }, { ...ok, outletId: 'a b' }, { ...ok, outletId: 'x' }, { ...ok, key: 'telma 40' },
      { ...ok, key: 'telmisartan:40:mg|tablet|' }, { ...ok, status: 'maybe' }, { ...ok, tappedAt: 'yesterday' },
      { ...ok, tappedAt: new Date(NOW.getTime() - (TAP_TTL_SECONDS + 60) * 1000).toISOString() },
    ]) expect(parseTap(bad, NOW), JSON.stringify(bad)).toBe('bad_request')
    expect(parseTap({ ...ok, key: 'hydrochlorothiazide:12.5:mg+telmisartan:40:mg|tablet|IR' }, NOW)).not.toBe('bad_request')
  })
})

describe('tapFromMetadata', () => {
  it('keeps only well-formed metadata', () => {
    const t = { outletId: OUT, key: K, status: 'in_stock', ts: NOW.toISOString(), source: 'counter_tap' }
    expect(tapFromMetadata(t)).toEqual(t)
    for (const bad of [null, 'x', { ...t, status: 'x' }, { ...t, ts: 'never' }, { ...t, key: 5 }]) expect(tapFromMetadata(bad)).toBeNull()
  })
})

describe('/api/stock/tap (#33, PLAN §7.6)', () => {
  it('503 without KV, and 503 for writes without a PIN configured', async () => {
    expect((await handleCounterTap(post({ outletId: OUT, key: K, status: 'in_stock' }), {}, NOW)).status).toBe(503)
    expect((await handleCounterTap(post({ outletId: OUT, key: K, status: 'in_stock' }), { DS_KV: memoryKV() }, NOW)).status).toBe(503)
  })

  it('401 for a wrong or missing PIN; nothing is written', async () => {
    const kv = memoryKV()
    expect((await handleCounterTap(post({ outletId: OUT, key: K, status: 'in_stock' }, '0000'), { DS_KV: kv, COUNTER_PIN: '2468' }, NOW)).status).toBe(401)
    expect((await handleCounterTap(post({ outletId: OUT, key: K, status: 'in_stock' }, ''), { DS_KV: kv, COUNTER_PIN: '2468' }, NOW)).status).toBe(401)
    expect(kv.data.size).toBe(0)
  })

  it('POST stores tap:<outlet>:<key> with server time and a 7-day TTL; the latest tap replaces the previous one', async () => {
    const kv = memoryKV()
    const env = { DS_KV: kv, COUNTER_PIN: '2468' }
    const res = await handleCounterTap(post({ outletId: OUT, key: K, status: 'in_stock' }), env, NOW)
    expect(res.status).toBe(201)
    expect(kv.data.get(`tap:${OUT}:${K}`)).toMatchObject({ ttl: TAP_TTL_SECONDS, metadata: { status: 'in_stock', ts: NOW.toISOString() } })
    const later = new Date(NOW.getTime() + 60_000)
    await handleCounterTap(post({ outletId: OUT, key: K, status: 'out_of_stock' }), env, later)
    expect(kv.data.size).toBe(1)
    expect(JSON.parse(kv.data.get(`tap:${OUT}:${K}`)!.value)).toMatchObject({ status: 'out_of_stock', ts: later.toISOString() })
  })

  it('400 for bad JSON or a bad tap, 413 for a huge body, 405 for other methods', async () => {
    const env = { DS_KV: memoryKV(), COUNTER_PIN: '2468' }
    expect((await handleCounterTap(post('nope'), env, NOW)).status).toBe(400)
    expect((await handleCounterTap(post({ outletId: OUT, key: K, status: 'in_stock', extra: 1 }), env, NOW)).status).toBe(400)
    expect((await handleCounterTap(post('x'.repeat(3000)), env, NOW)).status).toBe(413)
    expect((await handleCounterTap(new Request('https://app.test/api/stock/tap', { method: 'DELETE' }), env, NOW)).status).toBe(405)
  })

  it('GET lists every tap newest first (across list pages), or one outlet', async () => {
    const kv = memoryKV()
    const env = { DS_KV: kv, COUNTER_PIN: '2468' }
    for (let i = 0; i < 1203; i++) await handleCounterTap(post({ outletId: `ja_${String(i).padStart(4, '0')}`, key: K, status: 'in_stock' }), env, new Date(NOW.getTime() + i * 1000))
    await handleCounterTap(post({ outletId: OUT, key: K, status: 'out_of_stock' }), env, new Date(NOW.getTime() + 9_999_000))
    const all = (await (await handleCounterTap(get(), env, NOW)).json()) as { taps: { outletId: string }[] }
    expect(all.taps).toHaveLength(1204)
    expect(all.taps[0]!.outletId).toBe(OUT)
    const one = (await (await handleCounterTap(get(`?outletId=${OUT}`), env, NOW)).json()) as { taps: unknown[] }
    expect(one.taps).toEqual([{ outletId: OUT, key: K, status: 'out_of_stock', ts: new Date(NOW.getTime() + 9_999_000).toISOString(), source: 'counter_tap' }])
    expect((await handleCounterTap(get('?outletId=a%20b'), env, NOW)).status).toBe(400)
  })
})
