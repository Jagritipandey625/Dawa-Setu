import { describe, expect, it } from 'vitest'
import { handleStock, normalizeHeader, parseSheetsConfig, parseSheetTime, parseSheetValues, sheetUrl, type CacheLike } from './sheets'

const NOW = new Date('2026-12-09T06:00:00.000Z') // 11:30 IST
const IDS = { p_0074: 'telmisartan:40:mg|tablet|IR', p_0057: 'amlodipine_besilate:5:mg|tablet|IR', p_0081: 'metformin_hydrochloride:500:mg|tablet|SR' }
const SHEET_A = '1AbCdEfGhIjKlMnOpQrStUvWxYz0123456789'
const SHEET_B = '1ZyXwVuTsRqPoNmLkJiHgFeDcBa9876543210'
const HEADER = ['medicine_id', 'checked_at (YYYY-MM-DD HH:MM)', 'outlet_id', 'outlet_name', 'stock_status', 'notes']
const KEY = 'test-sheets-key-do-not-echo'
const CONFIG = JSON.stringify([
  { outletId: 'ja_PMBJK03980', sheetId: SHEET_A, range: 'A:R', dataSource: 'sample_sheet' },
  { outletId: 'govt_osm_way_212503396', sheetId: SHEET_B },
])

const ok = (values: unknown[][]) => new Response(JSON.stringify({ range: 'Sheet1!A1:R9', majorDimension: 'ROWS', values }), { status: 200 })
const req = (method = 'GET') => new Request('https://app.test/api/stock?x=1', { method })

function memoryCache(): CacheLike & { store: Map<string, Response> } {
  const store = new Map<string, Response>()
  return {
    store,
    async match(r) { return store.get(r.url)?.clone() },
    async put(r, res) { store.set(r.url, res) },
  }
}

describe('STOCK_SHEETS config', () => {
  it('reads the PLAN array form and the short map form; defaults to sample_sheet and A:Z', () => {
    expect(parseSheetsConfig(CONFIG)).toEqual([
      { outletId: 'ja_PMBJK03980', sheetId: SHEET_A, range: 'A:R', dataSource: 'sample_sheet' },
      { outletId: 'govt_osm_way_212503396', sheetId: SHEET_B, range: 'A:Z', dataSource: 'sample_sheet' },
    ])
    expect(parseSheetsConfig(JSON.stringify({ ja_PMBJK03980: `${SHEET_A}/Stock!A1:R500`, pvt_x_1: SHEET_B }))).toEqual([
      { outletId: 'ja_PMBJK03980', sheetId: SHEET_A, range: 'Stock!A1:R500', dataSource: 'sample_sheet' },
      { outletId: 'pvt_x_1', sheetId: SHEET_B, range: 'A:Z', dataSource: 'sample_sheet' },
    ])
  })
  it('skips bad entries, duplicates and unreadable JSON', () => {
    expect(parseSheetsConfig(undefined)).toEqual([])
    expect(parseSheetsConfig('')).toEqual([])
    expect(parseSheetsConfig('[]')).toEqual([])
    expect(parseSheetsConfig('{not json')).toEqual([])
    expect(parseSheetsConfig(JSON.stringify([
      { outletId: 'a b', sheetId: SHEET_A },
      { outletId: 'ok_1', sheetId: 'short' },
      { outletId: 'ok_2', sheetId: SHEET_A, dataSource: 'simulated' },
      { outletId: 'ok_3', sheetId: SHEET_A, dataSource: 'live_sheet' },
      { outletId: 'ok_3', sheetId: SHEET_B },
    ]))).toEqual([{ outletId: 'ok_3', sheetId: SHEET_A, range: 'A:Z', dataSource: 'live_sheet' }])
  })
})

describe('sheet cells', () => {
  it('normalizes header names (format hints in brackets are ignored)', () => {
    expect(normalizeHeader('checked_at (YYYY-MM-DD HH:MM)')).toBe('checked_at')
    expect(normalizeHeader(' Stock Status ')).toBe('stock_status')
  })
  it('reads IST wall-clock text, ISO with offset and Sheets date serials; rejects the rest', () => {
    expect(parseSheetTime('2026-12-09 10:00')).toBe('2026-12-09T04:30:00.000Z')
    expect(parseSheetTime('2026-12-09 09:05:30')).toBe('2026-12-09T03:35:30.000Z')
    expect(parseSheetTime('2026-12-09T10:00:00+05:30')).toBe('2026-12-09T04:30:00.000Z')
    // 2026-12-09 10:00 as a serial (days since 1899-12-30), IST wall clock
    expect(parseSheetTime(46365 + 10 / 24)).toBe('2026-12-09T04:30:00.000Z')
    for (const bad of ['', 'yesterday', '09/12/2026 10:00', '2026-02-31 10:00', '2026-12-09 25:00', null, undefined, 5, NaN, true])
      expect(parseSheetTime(bad), String(bad)).toBeNull()
  })
})

describe('parseSheetValues', () => {
  const sheet = { outletId: 'ja_PMBJK03980', dataSource: 'sample_sheet' as const }

  it('T36: an unknown medicine_id row is dropped and counted; the other rows are returned', () => {
    const out = parseSheetValues([
      HEADER,
      ['p_0081', '2026-12-09 10:00', 'ja_PMBJK03980', 'Kendra', 'IN_STOCK', ''],
      ['p_9999', '2026-12-09 10:00', 'ja_PMBJK03980', 'Kendra', 'IN_STOCK', ''],
      ['p_0057', '2026-12-09 09:00', 'ja_PMBJK03980', 'Kendra', 'OUT', ''],
    ], sheet, IDS, NOW)!
    expect(out.dropped).toBe(1)
    expect(out.droppedBy).toEqual({ unknown_id: 1 })
    expect(out.rows).toEqual([
      { outletId: 'ja_PMBJK03980', key: IDS.p_0081, status: 'in_stock', lastUpdatedAt: '2026-12-09T04:30:00.000Z', verificationSource: 'outlet_sheet', dataSource: 'sample_sheet' },
      { outletId: 'ja_PMBJK03980', key: IDS.p_0057, status: 'out_of_stock', lastUpdatedAt: '2026-12-09T03:30:00.000Z', verificationSource: 'outlet_sheet', dataSource: 'sample_sheet' },
    ])
    expect(out.updatedAt).toBe('2026-12-09T04:30:00.000Z')
  })

  it('drops bad / missing / future times, bad and UNKNOWN status, other outlets; skips blank lines', () => {
    const out = parseSheetValues([
      HEADER,
      ['p_0081', '', '', '', 'IN_STOCK'],
      ['p_0081', 'today', '', '', 'IN_STOCK'],
      ['p_0081', '2026-12-09 13:00', '', '', 'IN_STOCK'], // 1.5 h in the future
      ['p_0081', '2026-12-09 10:00', '', '', 'MAYBE'],
      ['p_0081', '2026-12-09 10:00', '', '', 'UNKNOWN'],
      ['p_0081', '2026-12-09 10:00', 'pvt_other', '', 'IN_STOCK'],
      ['', '', '', '', ''],
      [],
      ['p_0074', '2026-12-09 08:00', '', '', 'low'], // LOW -> in stock; blank outlet_id is fine
    ], sheet, IDS, NOW)!
    expect(out.droppedBy).toEqual({ bad_time: 3, bad_status: 1, unknown_status: 1, other_outlet: 1 })
    expect(out.dropped).toBe(6)
    expect(out.rows).toHaveLength(1)
    expect(out.rows[0]).toMatchObject({ key: IDS.p_0074, status: 'in_stock' })
  })

  it('several rows for one key (brands): in stock if any is, with that row time', () => {
    const out = parseSheetValues([
      HEADER,
      ['p_0074', '2026-12-09 11:00', '', '', 'OUT'],
      ['p_0074', '2026-12-09 08:00', '', '', 'IN_STOCK'],
      ['p_0074', '2026-12-09 07:00', '', '', 'IN_STOCK'],
    ], sheet, IDS, NOW)!
    expect(out.rows).toEqual([expect.objectContaining({ status: 'in_stock', lastUpdatedAt: '2026-12-09T02:30:00.000Z' })])
  })

  it('null when the header row lacks a required column or the values are not rows', () => {
    expect(parseSheetValues([['medicine_id', 'stock_status'], ['p_0074', 'OUT']], sheet, IDS, NOW)).toBeNull()
    expect(parseSheetValues(undefined, sheet, IDS, NOW)).toBeNull()
    expect(parseSheetValues([], sheet, IDS, NOW)).toBeNull()
  })

  it('does not treat prototype names as medicine ids', () => {
    expect(parseSheetValues([HEADER, ['constructor', '2026-12-09 10:00', '', '', 'IN_STOCK']], sheet, IDS, NOW)!.droppedBy).toEqual({ unknown_id: 1 })
  })
})

describe('GET /api/stock (#37, PLAN §7.5)', () => {
  const env = { SHEETS_API_KEY: KEY, STOCK_SHEETS: CONFIG }

  it('503 stock_unavailable without a key or without config, without calling upstream', async () => {
    let calls = 0
    const f = (async () => { calls++; return ok([]) }) as unknown as typeof fetch
    for (const e of [{}, { SHEETS_API_KEY: KEY }, { STOCK_SHEETS: CONFIG }, { SHEETS_API_KEY: KEY, STOCK_SHEETS: '[]' }]) {
      const res = await handleStock(req(), e, { ids: IDS, fetchImpl: f, cache: null })
      expect(res.status).toBe(503)
      expect(await res.json()).toEqual({ error: 'stock_unavailable' })
    }
    expect(calls).toBe(0)
    expect((await handleStock(req('POST'), env, { ids: IDS, fetchImpl: f, cache: null })).status).toBe(405)
  })

  it('reads every sheet in parallel with the key in a header (never in the URL) and merges the rows', async () => {
    const seen: { url: string; key: string | null }[] = []
    const f = (async (url: string, init?: RequestInit) => {
      seen.push({ url, key: new Headers(init?.headers).get('x-goog-api-key') })
      return url.includes(SHEET_A)
        ? ok([HEADER, ['p_0081', '2026-12-09 10:00', 'ja_PMBJK03980', 'K', 'IN_STOCK', ''], ['p_9999', '2026-12-09 10:00', '', '', 'IN_STOCK', '']])
        : ok([HEADER, ['p_0074', '2026-12-09 09:00', 'govt_osm_way_212503396', 'DDC', 'OUT', '']])
    }) as unknown as typeof fetch
    const res = await handleStock(req(), env, { ids: IDS, fetchImpl: f, now: () => NOW, cache: null })
    expect(res.status).toBe(200)
    expect(res.headers.get('cache-control')).toBe('public, max-age=30')
    const body = (await res.json()) as Record<string, unknown>
    expect(seen).toHaveLength(2)
    for (const s of seen) {
      expect(s.key).toBe(KEY)
      expect(s.url).not.toContain(KEY)
    }
    expect(seen[0]!.url).toBe(sheetUrl({ sheetId: SHEET_A, range: 'A:R' }))
    expect(body.fetchedAt).toBe(NOW.toISOString())
    expect(body.dropped).toBe(1)
    expect(body.droppedBy).toEqual({ unknown_id: 1 })
    expect(body.rows).toEqual([
      expect.objectContaining({ outletId: 'ja_PMBJK03980', key: IDS.p_0081, status: 'in_stock', verificationSource: 'outlet_sheet', dataSource: 'sample_sheet' }),
      expect.objectContaining({ outletId: 'govt_osm_way_212503396', key: IDS.p_0074, status: 'out_of_stock' }),
    ])
    expect(body.sources).toEqual([
      { outletId: 'ja_PMBJK03980', dataSource: 'sample_sheet', ok: true, updatedAt: '2026-12-09T04:30:00.000Z', rows: 1, dropped: 1 },
      { outletId: 'govt_osm_way_212503396', dataSource: 'sample_sheet', ok: true, updatedAt: '2026-12-09T03:30:00.000Z', rows: 1, dropped: 0 },
    ])
  })

  it('partial results: a slow sheet times out, a private one is a 403; neither body nor key is echoed', async () => {
    const env3 = { SHEETS_API_KEY: KEY, STOCK_SHEETS: JSON.stringify({ ja_PMBJK03980: SHEET_A, govt_osm_way_212503396: SHEET_B, pvt_x_1: '1' + SHEET_A.slice(1, -1) + 'Q' }) }
    const f = ((url: string, init?: RequestInit) => {
      if (url.includes(SHEET_A)) return Promise.resolve(ok([HEADER, ['p_0081', '2026-12-09 10:00', '', '', 'IN_STOCK', '']]))
      if (url.includes(SHEET_B)) return Promise.resolve(new Response(`{"error":{"message":"denied for key ${KEY}"}}`, { status: 403 }))
      return new Promise((_, reject) => init?.signal?.addEventListener('abort', () => reject(Object.assign(new Error('aborted'), { name: 'AbortError' }))))
    }) as unknown as typeof fetch
    const res = await handleStock(req(), env3, { ids: IDS, fetchImpl: f, now: () => NOW, cache: null, timeoutMs: 30 })
    expect(res.status).toBe(200)
    const text = await res.text()
    expect(text).not.toContain(KEY)
    expect(text).not.toContain('denied')
    const body = JSON.parse(text) as { rows: unknown[]; sources: { outletId: string; ok: boolean; error?: string; status?: number }[] }
    expect(body.rows).toHaveLength(1)
    expect(body.sources.map((s) => [s.outletId, s.ok, s.error, s.status])).toEqual([
      ['ja_PMBJK03980', true, undefined, undefined],
      ['govt_osm_way_212503396', false, 'upstream_error', 403],
      ['pvt_x_1', false, 'timeout', undefined],
    ])
  })

  it('calls fetch unbound, as Workers requires (no "Illegal invocation")', async () => {
    // Workers' fetch throws when called with a `this` (e.g. as deps.fetchImpl(...)); mimic that.
    const thisSeen: unknown[] = []
    const f = function (this: unknown) {
      thisSeen.push(this)
      if (this !== undefined) throw new TypeError('Illegal invocation')
      return Promise.resolve(ok([['name', 'qty'], ['x', 1]]))
    } as unknown as typeof fetch
    const env2 = { SHEETS_API_KEY: KEY, STOCK_SHEETS: JSON.stringify({ a_1x: SHEET_A }) }
    await handleStock(req(), env2, { ids: IDS, fetchImpl: f, now: () => NOW, cache: null })
    expect(thisSeen).toEqual([undefined])
  })

  it('trims whitespace and quotes a pasted key carries', async () => {
    let sent = ''
    const f = (async (_url: string, init?: RequestInit) => {
      sent = new Headers(init?.headers).get('x-goog-api-key') ?? ''
      return ok([['name', 'qty'], ['x', 1]])
    }) as unknown as typeof fetch
    const env2 = { SHEETS_API_KEY: ` "${KEY}"
`, STOCK_SHEETS: JSON.stringify({ a_1x: SHEET_A }) }
    await handleStock(req(), env2, { ids: IDS, fetchImpl: f, now: () => NOW, cache: null })
    expect(sent).toBe(KEY)
  })

  it('502 when every sheet fails (network error, unreadable body, missing columns)', async () => {
    const env2 = { SHEETS_API_KEY: KEY, STOCK_SHEETS: JSON.stringify({ a_1x: SHEET_A, b_1x: SHEET_B, c_1x: '2' + SHEET_A.slice(1) }) }
    const f = (async (url: string) => {
      if (url.includes(SHEET_A)) throw new TypeError('network down')
      if (url.includes(SHEET_B)) return new Response('<html>', { status: 200 })
      return ok([['name', 'qty'], ['x', 1]])
    }) as unknown as typeof fetch
    const res = await handleStock(req(), env2, { ids: IDS, fetchImpl: f, now: () => NOW, cache: null })
    expect(res.status).toBe(502)
    expect(await res.json()).toEqual({
      error: 'upstream_error',
      sources: [
        { outletId: 'a_1x', error: 'unreadable', status: null },
        { outletId: 'b_1x', error: 'unreadable', status: null },
        { outletId: 'c_1x', error: 'unreadable', status: 200 },
      ],
    })
  })

  it('30 s edge cache: a second request within the window does not read the sheets again', async () => {
    let calls = 0
    const f = (async () => { calls++; return ok([HEADER, ['p_0081', '2026-12-09 10:00', '', '', 'IN_STOCK', '']]) }) as unknown as typeof fetch
    const cache = memoryCache()
    const first = await handleStock(req(), env, { ids: IDS, fetchImpl: f, now: () => NOW, cache })
    const second = await handleStock(new Request('https://app.test/api/stock'), env, { ids: IDS, fetchImpl: f, now: () => NOW, cache })
    expect(calls).toBe(2) // two sheets, read once
    expect(await second.json()).toEqual(await first.json())
    expect([...cache.store.keys()]).toEqual(['https://app.test/api/stock'])
  })
})
