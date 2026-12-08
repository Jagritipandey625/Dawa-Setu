// Counter taps on Cloudflare KV (issue #33 / #37, docs/PLAN.md §7.6). Owner: Manoj. Pure helpers + handler.
//
// POST /api/stock/tap  { outletId, key, status, tappedAt? }  header x-counter-pin
//   -> KV `tap:<outletId>:<key>` = { outletId, key, status, ts, source: 'counter_tap' }, TTL 7 days.
//   ts = the tap time: `tappedAt` (a tap queued offline is sent later) clamped to [now - 7 days, now]; else now.
//   The server clock is the upper bound, so a tap can never claim to be fresher than it is.
// GET  /api/stock/tap[?outletId=...] -> { taps: [...] } newest first (from KV list metadata, no per-key reads).
// The PIN is a DEMO PIN (env COUNTER_PIN) that stops random writes; it is not real authentication, and the UI says
// "Demo counter mode". No IP, device or person is stored.

export interface KVLike {
  put(key: string, value: string, opts?: { expirationTtl?: number; metadata?: unknown }): Promise<void>
  list(opts: { prefix: string; cursor?: string; limit?: number }): Promise<{
    keys: { name: string; metadata?: unknown }[]
    list_complete: boolean
    cursor?: string
  }>
}

export interface CounterEnv {
  DS_KV?: KVLike
  COUNTER_PIN?: string
}

export interface CounterTap {
  outletId: string
  key: string
  status: 'in_stock' | 'out_of_stock'
  ts: string
  source: 'counter_tap'
}

export const TAP_TTL_SECONDS = 7 * 24 * 3600
export const MAX_LIST_PAGES = 5
export const OUTLET_RE = /^[A-Za-z0-9_.-]{3,80}$/
// composition key: salt:strength:unit(+...)|form|release  (validated by shape only; unknown keys simply match nothing)
export const KEY_RE = /^[a-z0-9_]+:[0-9.]+:[a-z0-9/._%-]+(?:\+[a-z0-9_]+:[0-9.]+:[a-z0-9/._%-]+)*\|[a-z_]+\|[A-Z]{2,3}$/

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' } })
const fail = (status: number, error: string) => json({ error }, status)

/** Constant-time string compare (the PIN is a demo PIN, but no timing hints either way). */
function samePin(a: string, b: string): boolean {
  let diff = a.length ^ b.length
  for (let i = 0; i < Math.max(a.length, b.length); i++) diff |= (a.charCodeAt(i) || 0) ^ (b.charCodeAt(i) || 0)
  return diff === 0
}

/** Validate a POST body. Returns the tap (with clamped ts) or an error code. */
export function parseTap(body: unknown, now: Date): CounterTap | 'bad_request' {
  if (typeof body !== 'object' || body === null || Array.isArray(body)) return 'bad_request'
  const b = body as Record<string, unknown>
  const allowed = new Set(['outletId', 'key', 'status', 'tappedAt'])
  if (Object.keys(b).some((k) => !allowed.has(k))) return 'bad_request'
  if (typeof b.outletId !== 'string' || !OUTLET_RE.test(b.outletId)) return 'bad_request'
  if (typeof b.key !== 'string' || b.key.length > 200 || !KEY_RE.test(b.key)) return 'bad_request'
  if (b.status !== 'in_stock' && b.status !== 'out_of_stock') return 'bad_request'
  let t = now.getTime()
  if (b.tappedAt !== undefined) {
    const parsed = typeof b.tappedAt === 'string' ? Date.parse(b.tappedAt) : NaN
    if (Number.isNaN(parsed)) return 'bad_request'
    if (parsed < now.getTime() - TAP_TTL_SECONDS * 1000) return 'bad_request' // too old to matter
    t = Math.min(parsed, t)
  }
  return { outletId: b.outletId, key: b.key, status: b.status, ts: new Date(t).toISOString(), source: 'counter_tap' }
}

/** A KV list entry's metadata -> CounterTap, or null if it is not one of ours. */
export function tapFromMetadata(m: unknown): CounterTap | null {
  if (typeof m !== 'object' || m === null) return null
  const r = m as Record<string, unknown>
  if (typeof r.outletId !== 'string' || typeof r.key !== 'string' || typeof r.ts !== 'string') return null
  if (r.status !== 'in_stock' && r.status !== 'out_of_stock') return null
  if (Number.isNaN(Date.parse(r.ts))) return null
  return { outletId: r.outletId, key: r.key, status: r.status, ts: r.ts, source: 'counter_tap' }
}

export async function handleCounterTap(request: Request, env: CounterEnv, now: Date = new Date()): Promise<Response> {
  if (!env.DS_KV) return fail(503, 'counter_unavailable')
  if (request.method === 'GET') {
    const outletId = new URL(request.url).searchParams.get('outletId')
    if (outletId !== null && !OUTLET_RE.test(outletId)) return fail(400, 'bad_request')
    const prefix = outletId ? `tap:${outletId}:` : 'tap:'
    const taps: CounterTap[] = []
    let cursor: string | undefined
    for (let page = 0; page < MAX_LIST_PAGES; page++) {
      const res = await env.DS_KV.list({ prefix, cursor, limit: 1000 })
      for (const k of res.keys) {
        const tap = tapFromMetadata(k.metadata)
        if (tap) taps.push(tap)
      }
      if (res.list_complete || !res.cursor) break
      cursor = res.cursor
    }
    taps.sort((a, b) => Date.parse(b.ts) - Date.parse(a.ts) || a.outletId.localeCompare(b.outletId))
    return json({ taps })
  }
  if (request.method !== 'POST') return fail(405, 'method_not_allowed')
  if (!env.COUNTER_PIN) return fail(503, 'counter_unavailable')
  if (!samePin(request.headers.get('x-counter-pin') ?? '', env.COUNTER_PIN)) return fail(401, 'bad_pin')
  let body: unknown
  try {
    const text = await request.text()
    if (text.length > 2000) return fail(413, 'too_large')
    body = JSON.parse(text)
  } catch {
    return fail(400, 'bad_request')
  }
  const tap = parseTap(body, now)
  if (tap === 'bad_request') return fail(400, 'bad_request')
  await env.DS_KV.put(`tap:${tap.outletId}:${tap.key}`, JSON.stringify(tap), { expirationTtl: TAP_TTL_SECONDS, metadata: tap })
  return json({ ok: true, tap }, 201)
}
