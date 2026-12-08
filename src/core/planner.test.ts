import { describe, expect, it } from 'vitest'
import type { CascadeContext } from './cascade'
import { MAX_STOPS, remainingLines, replan } from './planner'
import type { CompositionKey, Outlet, Outlook, PlanLine, Product, StockOutlook } from './types'

const NOW = new Date('2026-12-09T07:30:00.000Z')
const src = { id: 't', label: 'test', date: null }
const key = (s: string) => `${s}:5:mg|tablet|IR` as CompositionKey

const outlet = (id: string, kind: Outlet['kind'], lat: number, lng: number, extra: Partial<Outlet> = {}): Outlet => ({
  id, name: id, kind, lat, lng, locationAccuracyKm: 0.2, source: src, ...extra,
})
const facility = outlet('govt_dh', 'govt', 26.857, 80.926, {
  level: 'DH',
  lowCostOnCampus: [{ kind: 'ja', note: 'campus Kendra', source: src, outletId: 'ja_campus' }],
})

function product(id: string, kind: Product['kind'], k: CompositionKey | null, extra: Partial<Product> = {}): Product {
  return {
    id, name: id, aliases: [], kind, key: k, components: [], dosageForm: 'tablet', releaseType: 'IR', mrp: null, ppu: null,
    priceSource: null, priceDate: null, dns: false, dataStatus: 'demo_unverified', ...extra,
  }
}

/** A plan line as the cascade builds it; only the fields the planner reads matter. */
function line(id: string, k: CompositionKey | null, opts: { ja?: boolean; dns?: boolean; status?: PlanLine['status'] } = {}): PlanLine {
  const p = product(`brand_${id}`, 'brand', k, { dns: !!opts.dns })
  const askFor = { genericName: id, strength: null, form: null, release: null, jaProductName: null }
  return {
    rxLineId: id,
    product: p,
    hardStop: !!opts.dns,
    govt: { listed: true, match: 'exact', sources: [], askFor, counter: null },
    ja: opts.ja === false || opts.dns || !k ? null : { product: product(`ja_${id}`, 'ja', k), ppu: null, saving: null, outlets: [] },
    private: opts.dns ? null : { ceilingPpu: null, ceilingSource: null, outlets: [] },
    status: opts.status ?? 'not_got',
  }
}

const look = (o: Outlook): StockOutlook => ({ outlook: o, confidence: o === 'unknown' ? 'UNKNOWN' : 'VERIFIED', strength: o === 'unknown' ? null : 3, newest: null, lines: [] })

/** Context with an injected outlook table: `${outletId}|${key}` -> outlook (missing = unknown). */
function ctx(outlets: Outlet[], table: Record<string, Outlook>, over: Partial<CascadeContext> = {}): CascadeContext {
  const all = [facility, ...outlets]
  return {
    facility,
    location: null,
    byKey: new Map(),
    outlets: all,
    outletById: new Map(all.map((o) => [o.id, o])),
    freeLists: new Map(),
    stock: [],
    outlookOf: (id, k) => look((k && table[`${id}|${k}`]) || 'unknown'),
    now: NOW,
    ...over,
  }
}

const A = key('a')
const B = key('b')
const C = key('c')

describe('replan — fewest stops (#20, PLAN §6.6)', () => {
  it('T24: 3 missing lines, one Kendra has 2 recently_in -> that Kendra is stop 1', () => {
    const near = outlet('ja_near', 'ja', 26.858, 80.927) // nearest, but only 1 line
    const two = outlet('ja_two', 'ja', 26.87, 80.94) // farther, 2 lines recently_in
    const third = outlet('ja_third', 'ja', 26.88, 80.95)
    const c = ctx([near, two, third], {
      [`ja_near|${A}`]: 'recently_in',
      [`ja_two|${A}`]: 'recently_in',
      [`ja_two|${B}`]: 'recently_in',
      [`ja_third|${C}`]: 'recently_in',
    })
    const r = replan([line('l1', A), line('l2', B), line('l3', C)], c)
    expect(r.stops[0]?.outlet.id).toBe('ja_two')
    expect(r.stops[0]?.lines.map((l) => l.rxLineId)).toEqual(['l1', 'l2'])
    expect(r.stops[0]?.lines[0]?.product.id).toBe('ja_l1') // ask for the same-key JA product at a Kendra
    expect(r.stops[0]?.mapsUrl).toContain('destination=26.87,80.94')
    expect(r.stops[1]?.outlet.id).toBe('ja_third')
    expect(r.stops).toHaveLength(2)
    expect(r.leftovers).toEqual([])
  })

  it('uses private only for a line Jan Aushadhi cannot cover, even when the shop is nearer and covers more', () => {
    const ja = outlet('ja_1', 'ja', 26.87, 80.94)
    const pvt = outlet('pvt_next_door', 'private', 26.8571, 80.9261) // nearer than the Kendra, has all three
    const c = ctx([ja, pvt], {
      [`ja_1|${A}`]: 'recently_in',
      [`ja_1|${B}`]: 'mixed',
      [`pvt_next_door|${A}`]: 'recently_in',
      [`pvt_next_door|${B}`]: 'recently_in',
      [`pvt_next_door|${C}`]: 'recently_in',
    })
    // C has no Jan Aushadhi product -> only C may go private.
    const r = replan([line('l1', A), line('l2', B), line('l3', C, { ja: false })], c)
    expect(r.stops.map((s) => [s.tier, s.outlet.id, s.lines.map((l) => l.rxLineId)])).toEqual([
      ['jan_aushadhi', 'ja_1', ['l1', 'l2']],
      ['private', 'pvt_next_door', ['l3']],
    ])
    expect(r.stops[1]?.lines[0]?.product.id).toBe('brand_l3') // the prescribed medicine at a private shop
  })

  it('a line with a JA product but no Kendra with recent in/mixed evidence may go private', () => {
    const ja = outlet('ja_1', 'ja', 26.87, 80.94)
    const pvt = outlet('pvt_1', 'private', 26.86, 80.93)
    const c = ctx([ja, pvt], { [`pvt_1|${A}`]: 'recently_in', [`ja_1|${A}`]: 'recently_out' })
    const r = replan([line('l1', A)], c)
    expect(r.stops).toHaveLength(1)
    expect(r.stops[0]).toMatchObject({ tier: 'private', outlet: { id: 'pvt_1' } })
  })

  it('JA stops always come before private stops', () => {
    const ja = outlet('ja_1', 'ja', 26.9, 80.99)
    const pvt = outlet('pvt_1', 'private', 26.857, 80.926)
    const c = ctx([ja, pvt], { [`ja_1|${A}`]: 'mixed', [`pvt_1|${B}`]: 'recently_in', [`pvt_1|${C}`]: 'recently_in' })
    const r = replan([line('l1', A), line('l2', B, { ja: false }), line('l3', C, { ja: false })], c)
    expect(r.stops.map((s) => s.tier)).toEqual(['jan_aushadhi', 'private'])
  })

  it('recently_in outranks mixed; ties go to the on-campus Kendra, then the nearer one', () => {
    const campus = outlet('ja_campus', 'ja', 26.87, 80.94) // on campus but (oddly) farther than ja_near
    const near = outlet('ja_near', 'ja', 26.858, 80.927)
    const mixedMany = outlet('ja_mixed', 'ja', 26.857, 80.926)
    const c = ctx([campus, near, mixedMany], {
      [`ja_campus|${A}`]: 'recently_in',
      [`ja_near|${A}`]: 'recently_in',
      [`ja_mixed|${A}`]: 'mixed',
      [`ja_mixed|${B}`]: 'mixed',
    })
    const r = replan([line('l1', A), line('l2', B)], c)
    expect(r.stops[0]).toMatchObject({ outlet: { id: 'ja_campus' }, onCampus: true })
    expect(r.stops[1]?.outlet.id).toBe('ja_mixed')
  })

  it('at most 3 stops; leftovers say why and list the nearest Kendras', () => {
    const ks = ['a', 'b', 'c', 'd'].map(key)
    const kendras = ks.map((_, i) => outlet(`ja_${i}`, 'ja', 26.86 + i * 0.01, 80.93))
    const table: Record<string, Outlook> = {}
    ks.forEach((k, i) => (table[`ja_${i}|${k}`] = 'recently_in'))
    const lines = ks.map((k, i) => line(`l${i}`, k))
    const r = replan([...lines, line('l_unknown_stock', key('z'))], ctx(kendras, table))
    expect(r.stops).toHaveLength(MAX_STOPS)
    const byId = Object.fromEntries(r.leftovers.map((l) => [l.rxLineId, l]))
    expect(byId.l3?.reason).toBe('over_stop_limit')
    expect(byId.l3?.nearestKendras[0]?.outlet.id).toBe('ja_3') // recently_in ranks first
    expect(byId.l_unknown_stock?.reason).toBe('stock_not_known')
    expect(byId.l_unknown_stock?.nearestKendras.map((k) => k.outlet.id)).toEqual(['ja_0', 'ja_1', 'ja_2'])
  })

  it('hard-stop lines get no stop and no alternative; unknown composition has no Kendras', () => {
    const ja = outlet('ja_1', 'ja', 26.87, 80.94)
    const pvt = outlet('pvt_1', 'private', 26.86, 80.93)
    const W = key('warfarin_sodium')
    const c = ctx([ja, pvt], { [`ja_1|${W}`]: 'recently_in', [`pvt_1|${W}`]: 'recently_in' })
    const r = replan([line('w', W, { dns: true }), line('t0', null)], c)
    expect(r.stops).toEqual([])
    expect(r.hardStops).toEqual(['w'])
    expect(r.leftovers).toEqual([{ rxLineId: 't0', product: expect.objectContaining({ id: 'brand_t0' }), reason: 'composition_unknown', nearestKendras: [] }])
  })

  it('never plans another government facility as a stop', () => {
    const otherGovt = outlet('govt_other', 'govt', 26.858, 80.927, { level: 'DH' })
    const c = ctx([otherGovt], { [`govt_other|${A}`]: 'recently_in' })
    const r = replan([line('l1', A)], c)
    expect(r.stops).toEqual([])
    expect(r.leftovers[0]?.reason).toBe('stock_not_known')
  })

  it('remainingLines keeps Not given and unanswered lines only', () => {
    const ls = [line('a', A, { status: 'not_got' }), line('b', B, { status: 'got_govt' }), line('c', C, { status: 'pending' })]
    expect(remainingLines(ls).map((l) => l.rxLineId)).toEqual(['a', 'c'])
  })

  it('runs in < 50 ms for 10 lines x 250 outlets', () => {
    const outlets: Outlet[] = []
    const table: Record<string, Outlook> = {}
    const keys = Array.from({ length: 10 }, (_, i) => key(`s${i}`))
    for (let i = 0; i < 250; i++) {
      const kind = i % 5 === 0 ? 'private' : 'ja'
      outlets.push(outlet(`o${i}`, kind, 26.75 + (i % 25) * 0.01, 80.85 + Math.floor(i / 25) * 0.01))
      keys.forEach((k, j) => {
        if ((i + j) % 3 === 0) table[`o${i}|${k}`] = (i + j) % 2 ? 'recently_in' : 'mixed'
      })
    }
    const c = ctx(outlets, table)
    const lines = keys.map((k, i) => line(`l${i}`, k, { ja: i % 4 !== 0 }))
    const t0 = performance.now()
    const r = replan(lines, c, { candidates: 250 })
    expect(performance.now() - t0).toBeLessThan(50)
    expect(r.stops.length).toBeLessThanOrEqual(MAX_STOPS)
  })
})
