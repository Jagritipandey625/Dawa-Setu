// GET /api/stock — outlet stock sheets via Google Sheets API v4 (issue #37, docs/PLAN.md §7.5, DECISIONS D4). Owner: Manoj.
//
// Each outlet keeps its own inventory sheet ("anyone with the link can view"); we read it server-side with a
// read-only API key (Pages secret SHEETS_API_KEY) and `spreadsheets.values.get`. Rows carry our `medicine_id`, mapped
// to a composition key with functions/api/_data/med_ids.json (no name matching on the server).
//
// Config (env STOCK_SHEETS, a JSON string; sheet ids are not secret):
//   [{ "outletId": "ja_PMBJK03980", "sheetId": "<spreadsheet id>", "range": "A:R", "dataSource": "sample_sheet" }, ...]
//   or the short form { "<outletId>": "<spreadsheetId>[/<range>]", ... }.
//   dataSource defaults to 'sample_sheet' (our demo sheets, shown with the Demo tag); only a REAL outlet's own sheet
//   may be 'live_sheet' (the one stock source without the Demo tag, CLAUDE.md §2). range defaults to 'A:Z' (first tab).
//
// 200 { fetchedAt, rows: StockRow[], dropped, droppedBy, sources: [{ outletId, dataSource, ok, updatedAt, rows, dropped, error?, status? }] }
//     partial results allowed: a failed sheet is listed with ok:false and an error code.
// 405 not GET · 502 upstream_error (every sheet failed) · 503 stock_unavailable (no key / no config)
//     -> the app keeps its cached / demo stock (src/data/liveStock.ts).
// 3.5 s timeout per sheet, all sheets in parallel; 30 s edge cache (Cache API). The key is sent in a header, never put
// in a URL, response or log; upstream bodies are never echoed (status code only). No patient data passes through here.

import type { CompositionKey, StockDataSource, StockRow } from '../../../src/core/types'

export interface SheetsEnv {
  SHEETS_API_KEY?: string
  STOCK_SHEETS?: string
}

export interface SheetConfig {
  outletId: string
  sheetId: string
  range: string
  dataSource: Extract<StockDataSource, 'sample_sheet' | 'live_sheet'>
}

export type DropReason = 'unknown_id' | 'bad_time' | 'bad_status' | 'unknown_status' | 'other_outlet'

export interface SheetResult {
  outletId: string
  dataSource: SheetConfig['dataSource']
  ok: boolean
  /** Newest accepted `checked_at` in this sheet (ISO), null if none. */
  updatedAt: string | null
  rows: number
  dropped: number
  error?: 'timeout' | 'upstream_error' | 'unreadable'
  /** Upstream HTTP status only (e.g. 403 = sheet not shared); never the body. */
  status?: number
}

/** Minimal Cache API surface (Cloudflare `caches.default`), injectable for tests. */
export interface CacheLike {
  match(request: Request): Promise<Response | undefined>
  put(request: Request, response: Response): Promise<void>
}

export interface StockDeps {
  /** medicine_id -> composition key. */
  ids: Readonly<Record<string, string>>
  fetchImpl?: typeof fetch
  now?: () => Date
  cache?: CacheLike | null
  timeoutMs?: number
}

export const SHEET_TIMEOUT_MS = 3500
export const EDGE_CACHE_SECONDS = 30
export const MAX_SHEETS = 20
export const MAX_ROWS_PER_SHEET = 5000
/** A checked_at more than this far in the future is a typo, not a fresher claim. */
export const FUTURE_SLACK_MS = 15 * 60_000
/** Sheet times are written in IST (wall clock) unless they carry their own offset. */
export const IST_OFFSET_MS = 5.5 * 3600_000

const OUTLET_RE = /^[A-Za-z0-9_.-]{3,80}$/
const SHEET_ID_RE = /^[A-Za-z0-9_-]{20,100}$/
// A1 notation, optionally with a tab name: letters, digits, spaces and !:_.'- only
const RANGE_RE = /^[A-Za-z0-9 !:_.'-]{1,100}$/

const json = (body: unknown, status = 200, extra: Record<string, string> = {}) =>
  new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', ...extra } })
const fail = (status: number, error: string) => json({ error }, status)

function sheetEntry(outletId: unknown, v: unknown): SheetConfig | null {
  let sheetId: unknown
  let range: unknown
  let dataSource: unknown = 'sample_sheet'
  if (typeof v === 'string') {
    const slash = v.indexOf('/')
    sheetId = slash < 0 ? v : v.slice(0, slash)
    range = slash < 0 ? undefined : v.slice(slash + 1)
  } else if (typeof v === 'object' && v !== null) {
    const o = v as Record<string, unknown>
    sheetId = o.sheetId
    range = o.range
    dataSource = o.dataSource ?? 'sample_sheet'
  } else return null
  if (typeof outletId !== 'string' || !OUTLET_RE.test(outletId)) return null
  if (typeof sheetId !== 'string' || !SHEET_ID_RE.test(sheetId.trim())) return null
  const r = typeof range === 'string' && range.trim() ? range.trim() : 'A:Z'
  if (!RANGE_RE.test(r)) return null
  if (dataSource !== 'sample_sheet' && dataSource !== 'live_sheet') return null
  return { outletId, sheetId: sheetId.trim(), range: r, dataSource }
}

/** STOCK_SHEETS -> configs. Invalid entries are skipped; unreadable JSON -> []. */
export function parseSheetsConfig(raw: string | undefined): SheetConfig[] {
  if (!raw || !raw.trim()) return []
  let v: unknown
  try {
    v = JSON.parse(raw)
  } catch {
    return []
  }
  const out: SheetConfig[] = []
  if (Array.isArray(v)) {
    for (const e of v) {
      const c = typeof e === 'object' && e !== null ? sheetEntry((e as Record<string, unknown>).outletId, e) : null
      if (c) out.push(c)
    }
  } else if (typeof v === 'object' && v !== null) {
    for (const [outletId, e] of Object.entries(v)) {
      const c = sheetEntry(outletId, e)
      if (c) out.push(c)
    }
  }
  const seen = new Set<string>()
  return out.filter((c) => !seen.has(c.outletId) && seen.add(c.outletId)).slice(0, MAX_SHEETS)
}

/** "checked_at (YYYY-MM-DD HH:MM)" -> "checked_at". */
export function normalizeHeader(h: unknown): string {
  return String(h ?? '')
    .replace(/\(.*?\)/g, '')
    .trim()
    .toLowerCase()
    .replace(/[\s-]+/g, '_')
}

/**
 * A sheet time -> ISO, or null. Accepts a Sheets date serial (UNFORMATTED_VALUE), "YYYY-MM-DD HH:MM[:SS]" (IST wall
 * clock, the format in docs/STOCK_SHEET_FORMAT.md) and ISO 8601 with Z / an offset.
 */
export function parseSheetTime(v: unknown): string | null {
  let ms: number
  if (typeof v === 'number') {
    // days since 1899-12-30, as IST wall clock; a plausible range only (2000-2100)
    if (!Number.isFinite(v) || v < 36526 || v > 73051) return null
    ms = Math.round((v - 25569) * 86400_000) - IST_OFFSET_MS
  } else if (typeof v === 'string') {
    const s = v.trim()
    const m = /^(\d{4})-(\d{2})-(\d{2})[ T](\d{1,2}):(\d{2})(?::(\d{2}))?$/.exec(s)
    if (m) {
      const [, y, mo, d, h, mi, se] = m.map(Number) as [number, number, number, number, number, number, number]
      if (mo < 1 || mo > 12 || d < 1 || d > 31 || h > 23 || mi > 59 || (se || 0) > 59) return null
      ms = Date.UTC(y, mo - 1, d, h, mi, se || 0) - IST_OFFSET_MS
      if (new Date(ms + IST_OFFSET_MS).getUTCDate() !== d) return null // 31 Feb etc.
    } else if (/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2}(\.\d+)?)?(Z|[+-]\d{2}:\d{2})$/.test(s)) {
      ms = Date.parse(s)
    } else return null
  } else return null
  return Number.isNaN(ms) ? null : new Date(ms).toISOString()
}

const STATUS: Record<string, StockRow['status'] | 'unknown'> = { in_stock: 'in_stock', low: 'in_stock', out: 'out_of_stock', out_of_stock: 'out_of_stock', unknown: 'unknown' }

/**
 * One sheet's values (first row = headers, matched by name) -> StockRows for that outlet.
 * Unknown medicine_id, unreadable / missing / future checked_at, bad stock_status, UNKNOWN status or a row naming a
 * different outlet_id are dropped and counted. Several rows for one key (different brands) -> in stock if any is;
 * the timestamp is the newest row with that status.
 */
export function parseSheetValues(
  values: unknown,
  sheet: Pick<SheetConfig, 'outletId' | 'dataSource'>,
  ids: Readonly<Record<string, string>>,
  now: Date,
): { rows: StockRow[]; dropped: number; droppedBy: Partial<Record<DropReason, number>>; updatedAt: string | null } | null {
  if (!Array.isArray(values) || !Array.isArray(values[0])) return null
  const headers = (values[0] as unknown[]).map(normalizeHeader)
  const col = (name: string) => headers.indexOf(name)
  const iId = col('medicine_id')
  const iAt = col('checked_at')
  const iStatus = col('stock_status')
  const iOutlet = col('outlet_id')
  if (iId < 0 || iAt < 0 || iStatus < 0) return null

  const droppedBy: Partial<Record<DropReason, number>> = {}
  const drop = (r: DropReason) => (droppedBy[r] = (droppedBy[r] ?? 0) + 1)
  const best = new Map<string, { status: StockRow['status']; ts: number }>()
  const latest = now.getTime() + FUTURE_SLACK_MS
  let newest = -Infinity

  for (const raw of values.slice(1, MAX_ROWS_PER_SHEET + 1)) {
    if (!Array.isArray(raw)) continue
    const cell = (i: number): unknown => (i >= 0 ? raw[i] : undefined)
    const text = (i: number) => String(cell(i) ?? '').trim()
    if (raw.every((c) => String(c ?? '').trim() === '')) continue // blank line: not a row
    const outlet = text(iOutlet)
    if (outlet && outlet !== sheet.outletId) {
      drop('other_outlet')
      continue
    }
    const key = Object.prototype.hasOwnProperty.call(ids, text(iId)) ? ids[text(iId)] : undefined
    if (!key) {
      drop('unknown_id')
      continue
    }
    const status = STATUS[text(iStatus).toLowerCase().replace(/[\s-]+/g, '_')]
    if (!status) {
      drop('bad_status')
      continue
    }
    if (status === 'unknown') {
      drop('unknown_status')
      continue
    }
    const iso = parseSheetTime(cell(iAt))
    const ts = iso ? Date.parse(iso) : NaN
    if (Number.isNaN(ts) || ts > latest) {
      drop('bad_time')
      continue
    }
    newest = Math.max(newest, ts)
    const prev = best.get(key)
    // in stock if ANY row is; within the winning status, the newest time
    if (!prev || (status === 'in_stock' && prev.status === 'out_of_stock') || (status === prev.status && ts > prev.ts)) best.set(key, { status, ts })
  }

  const rows: StockRow[] = [...best].map(([key, b]) => ({
    outletId: sheet.outletId,
    key: key as CompositionKey,
    status: b.status,
    lastUpdatedAt: new Date(b.ts).toISOString(),
    verificationSource: 'outlet_sheet',
    dataSource: sheet.dataSource,
  }))
  const dropped = Object.values(droppedBy).reduce((a, b) => a + (b ?? 0), 0)
  return { rows, dropped, droppedBy, updatedAt: Number.isFinite(newest) ? new Date(newest).toISOString() : null }
}

export function sheetUrl(c: Pick<SheetConfig, 'sheetId' | 'range'>): string {
  // UNFORMATTED + SERIAL_NUMBER: dates come back as numbers, not in the sheet's locale format (09/12 vs 12/09)
  return (
    `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(c.sheetId)}/values/${encodeURIComponent(c.range)}` +
    '?majorDimension=ROWS&valueRenderOption=UNFORMATTED_VALUE&dateTimeRenderOption=SERIAL_NUMBER'
  )
}

async function readSheet(
  c: SheetConfig,
  key: string,
  deps: Required<Pick<StockDeps, 'ids' | 'fetchImpl' | 'timeoutMs'>>,
  now: Date,
): Promise<{ result: SheetResult; rows: StockRow[]; droppedBy: Partial<Record<DropReason, number>> }> {
  const base: SheetResult = { outletId: c.outletId, dataSource: c.dataSource, ok: false, updatedAt: null, rows: 0, dropped: 0 }
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), deps.timeoutMs)
  let res: Response
  let body: unknown
  try {
    // Call fetch unbound: as a method (deps.fetchImpl(...)) Workers throws "Illegal invocation".
    const doFetch = deps.fetchImpl
    res = await doFetch(sheetUrl(c), { method: 'GET', signal: controller.signal, headers: { 'x-goog-api-key': key, accept: 'application/json' } })
    if (!res.ok) return { result: { ...base, error: 'upstream_error', status: res.status }, rows: [], droppedBy: {} }
    body = await res.json()
  } catch (e) {
    const aborted = (e as { name?: string })?.name === 'AbortError'
    return { result: { ...base, error: aborted ? 'timeout' : 'unreadable' }, rows: [], droppedBy: {} }
  } finally {
    clearTimeout(timer)
  }
  const parsed = parseSheetValues((body as { values?: unknown } | null)?.values, c, deps.ids, now)
  if (!parsed) return { result: { ...base, error: 'unreadable', status: res.status }, rows: [], droppedBy: {} }
  return {
    result: { ...base, ok: true, updatedAt: parsed.updatedAt, rows: parsed.rows.length, dropped: parsed.dropped },
    rows: parsed.rows,
    droppedBy: parsed.droppedBy,
  }
}

function edgeCache(): CacheLike | null {
  const c = (globalThis as { caches?: { default?: CacheLike } }).caches
  return c?.default ?? null
}

/** The whole handler; fetch, clock, cache and the id map are injectable for tests. */
export async function handleStock(request: Request, env: SheetsEnv, deps: StockDeps): Promise<Response> {
  if (request.method !== 'GET') return fail(405, 'method_not_allowed')
  const sheets = parseSheetsConfig(env.STOCK_SHEETS)
  // A pasted key often carries a newline, space or quotes; any of those makes fetch() reject the header.
  const key = (env.SHEETS_API_KEY ?? '').replace(/\s+/g, '').replace(/^["']+|["']+$/g, '')
  if (!key || !sheets.length) return fail(503, 'stock_unavailable')

  const cache = deps.cache === undefined ? edgeCache() : deps.cache
  // One cache entry for everyone: the response holds no per-user data. The query string is ignored.
  const cacheKey = new Request(new URL('/api/stock', request.url).toString(), { method: 'GET' })
  if (cache) {
    try {
      const hit = await cache.match(cacheKey)
      if (hit) return hit
    } catch {
      /* cache trouble never blocks a fresh read */
    }
  }

  const now = (deps.now ?? (() => new Date()))()
  const full = { ids: deps.ids, fetchImpl: deps.fetchImpl ?? fetch, timeoutMs: deps.timeoutMs ?? SHEET_TIMEOUT_MS }
  const results = await Promise.all(sheets.map((c) => readSheet(c, key, full, now)))
  if (!results.some((r) => r.result.ok)) {
    // Codes only (never the key or sheet content), so a misconfigured key can be told from a timeout.
    const why = results.map((r) => ({ outletId: r.result.outletId, error: r.result.error ?? null, status: r.result.status ?? null }))
    return json({ error: 'upstream_error', sources: why }, 502)
  }

  const droppedBy: Partial<Record<DropReason, number>> = {}
  for (const r of results) for (const [k, n] of Object.entries(r.droppedBy)) droppedBy[k as DropReason] = (droppedBy[k as DropReason] ?? 0) + (n ?? 0)
  const body = {
    fetchedAt: now.toISOString(),
    rows: results.flatMap((r) => r.rows),
    dropped: results.reduce((a, r) => a + r.result.dropped, 0),
    droppedBy,
    sources: results.map((r) => r.result),
  }
  const res = json(body, 200, { 'cache-control': `public, max-age=${EDGE_CACHE_SECONDS}` })
  if (cache) {
    try {
      await cache.put(cacheKey, res.clone())
    } catch {
      /* not cached: the next request reads the sheets again */
    }
  }
  return res
}
