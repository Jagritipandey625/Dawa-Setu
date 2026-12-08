import { describe, expect, it } from 'vitest'
import { basicOutlook, buildMedicinePlan, planTiers, type CascadeContext } from './cascade'
import type { FreeListEntryLike } from './govtFree'
import { CASCADE, type CompositionKey, type Outlet, type Product, type StockRow } from './types'

const NOW = new Date('2026-12-09T07:30:00.000Z')
const ago = (h: number) => new Date(NOW.getTime() - h * 3_600_000).toISOString()
const K = 'amlodipine_besilate:5:mg|tablet|IR' as CompositionKey
const K_WARF = 'warfarin_sodium:5:mg|tablet|IR' as CompositionKey
const src = { id: 't', label: 'test', date: null }

const outlet = (id: string, kind: Outlet['kind'], lat: number, lng: number, extra: Partial<Outlet> = {}): Outlet => ({
  id, name: id, kind, lat, lng, locationAccuracyKm: 0.2, source: src, ...extra,
})
const facility = outlet('govt_dh', 'govt', 26.857, 80.926, {
  level: 'DH',
  lowCostOnCampus: [
    { kind: 'ja', note: 'campus Kendra', source: src, outletId: 'ja_campus' },
    { kind: 'hrf', note: 'HRF counter', source: src },
  ],
})
const jaCampus = outlet('ja_campus', 'ja', 26.857, 80.926)
const jaNear = outlet('ja_near', 'ja', 26.86, 80.93)
const jaFar = outlet('ja_far', 'ja', 26.95, 81.0)
const pvtNearest = outlet('pvt_next_door', 'private', 26.8571, 80.9261) // nearer than every Kendra
const outlets = [facility, jaCampus, jaNear, jaFar, pvtNearest]

function product(p: Partial<Product> & Pick<Product, 'id' | 'name' | 'kind' | 'key'>): Product {
  return {
    aliases: [], components: [], dosageForm: 'tablet', releaseType: 'IR', mrp: null, ppu: null, priceSource: null,
    priceDate: null, dns: false, dataStatus: 'demo_unverified', ...p,
  }
}
const amloComp = [{ saltId: 'amlodipine_besilate', saltName: 'Amlodipine Besilate', strengthValue: 5, strengthUnit: 'mg' }]
const amlopres = product({ id: 'p_b', name: 'Amlopres 5 Tablet', kind: 'brand', key: K, components: amloComp, ppu: 3.24 })
const jaAmlo = product({ id: 'p_ja', name: 'Amlodipine Tablets IP 5mg', kind: 'ja', key: K, components: amloComp, ppu: 0.57 })
const warfarin = product({
  id: 'p_w', name: 'Warf 5 Tablet', kind: 'brand', key: K_WARF, dns: true,
  components: [{ saltId: 'warfarin_sodium', saltName: 'Warfarin Sodium', strengthValue: 5, strengthUnit: 'mg' }],
})
const jaWarf = product({ id: 'p_jw', name: 'Warfarin Tablets IP 5mg', kind: 'ja', key: K_WARF, components: warfarin.components })

const row = (outletId: string, status: StockRow['status'], h: number | null, verificationSource: StockRow['verificationSource'] = 'counter_tap'): StockRow => ({
  outletId, key: K, status, lastUpdatedAt: h === null ? null : ago(h), verificationSource, dataSource: 'simulated',
})

function ctx(over: Partial<CascadeContext> = {}): CascadeContext {
  const stock = over.stock ?? [
    row('govt_dh', 'in_stock', 2),
    row('ja_campus', 'out_of_stock', 3),
    row('ja_near', 'in_stock', 4),
    row('pvt_next_door', 'in_stock', 1, 'patient_report'),
  ]
  return {
    facility,
    location: null,
    byKey: new Map<CompositionKey, Product[]>([[K, [jaAmlo, amlopres]], [K_WARF, [jaWarf, warfarin]]]),
    outlets,
    outletById: new Map(outlets.map((o) => [o.id, o])),
    freeLists: new Map<string, FreeListEntryLike[]>([[K, [{ level: 'DH', match: 'exact', sourceRef: src }]]]),
    stock,
    outlookOf: basicOutlook(stock, NOW),
    now: NOW,
    ...over,
  }
}

describe('buildMedicinePlan (#12, PLAN §6.5)', () => {
  it('builds govt -> JA -> private for a brand listed free at this level', () => {
    const plan = buildMedicinePlan({ rxLineId: 'l1', product: amlopres }, ctx())
    expect(plan.hardStop).toBe(false)
    expect(plan.govt).toMatchObject({ listed: true, match: 'exact', askFor: { genericName: 'Amlodipine Besilate', strength: '5 mg', jaProductName: 'Amlodipine Tablets IP 5mg' } })
    expect(plan.govt.counter?.outlet.id).toBe('govt_dh')
    expect(plan.govt.counter?.outlook).toMatchObject({ outlook: 'recently_in', confidence: 'VERIFIED' })
    expect(plan.ja?.product.id).toBe('p_ja')
    expect(plan.ja?.saving).toBe(2.67)
    expect(plan.status).toBe('pending')
  })

  it('lists the on-campus Kendra first, then nearest Kendras ranked by outlook -> confidence -> distance', () => {
    const plan = buildMedicinePlan({ rxLineId: 'l1', product: amlopres }, ctx())
    // campus first even though it reported out; then ja_near (recently in) before ja_far (unknown)
    expect(plan.ja?.outlets.map((o) => o.outlet.id)).toEqual(['ja_campus', 'ja_near', 'ja_far'])
    expect(plan.ja?.outlets[0]?.outlook.outlook).toBe('recently_out')
    expect(plan.ja?.outlets[1]?.stock?.status).toBe('in_stock')
  })

  it('T7: a do-not-substitute medicine is a hard stop: no JA and no private tier, even with a same-key JA product', () => {
    const plan = buildMedicinePlan({ rxLineId: 'l2', product: warfarin }, ctx())
    expect(plan.hardStop).toBe(true)
    expect(plan.ja).toBeNull()
    expect(plan.private).toBeNull()
    expect(plan.govt.askFor).toMatchObject({ genericName: 'Warf 5 Tablet', jaProductName: null })
  })

  it('T9 / T16: an unknown composition (no key) is not listed and gets no JA alternative', () => {
    const tier0 = product({ id: 'p_t0', name: 'Unknown Brand', kind: 'brand', key: null })
    const plan = buildMedicinePlan({ rxLineId: 'l3', product: tier0 }, ctx())
    expect(plan.govt.listed).toBe(false)
    expect(plan.ja).toBeNull()
    expect(plan.govt.askFor).toEqual({ genericName: 'Unknown Brand', strength: null, form: 'tablet', release: 'IR', jaProductName: null })
    expect(plan.private?.outlets.every((o) => o.outlook.outlook === 'unknown')).toBe(true)
  })

  it('T17: a null price stays null (no saving), and a JA price that is not lower gives no saving', () => {
    const noPrice = buildMedicinePlan({ rxLineId: 'l4', product: { ...amlopres, ppu: null } }, ctx())
    expect(noPrice.ja?.saving).toBeNull()
    const jaNoPrice = buildMedicinePlan({ rxLineId: 'l5', product: amlopres }, ctx({ byKey: new Map([[K, [{ ...jaAmlo, ppu: null }, amlopres]]]) }))
    expect(jaNoPrice.ja?.ppu).toBeNull()
    expect(jaNoPrice.ja?.saving).toBeNull()
    const cheapBrand = buildMedicinePlan({ rxLineId: 'l6', product: { ...amlopres, ppu: 0.5 } }, ctx())
    expect(cheapBrand.ja?.saving).toBeNull()
  })

  it('T18: a private shop that is nearer (and in stock) still comes last, in its own tier', () => {
    const plan = buildMedicinePlan({ rxLineId: 'l1', product: amlopres }, ctx())
    expect(planTiers(plan).map((t) => t.tier)).toEqual([...CASCADE])
    expect(plan.ja?.outlets.some((o) => o.outlet.kind === 'private')).toBe(false)
    expect(plan.private?.outlets[0]?.outlet.id).toBe('pvt_next_door')
    // a patient report alone is never VERIFIED
    expect(plan.private?.outlets[0]?.outlook.confidence).toBe('ESTIMATED')
  })

  it('not listed at a lower level; no facility -> not listed and no counter', () => {
    const phc = outlet('govt_phc', 'govt', 26.9, 80.95, { level: 'PHC' })
    expect(buildMedicinePlan({ rxLineId: 'l1', product: amlopres }, ctx({ facility: phc })).govt.listed).toBe(false)
    const none = buildMedicinePlan({ rxLineId: 'l1', product: amlopres }, ctx({ facility: null }))
    expect(none.govt).toMatchObject({ listed: false, counter: null })
    expect(none.ja?.outlets[0]?.distanceKm).toBeNull()
  })

  it('measures distance from the patient when the location is known', () => {
    const plan = buildMedicinePlan({ rxLineId: 'l1', product: amlopres }, ctx({ location: { lat: 26.95, lng: 81.0 } }))
    expect(plan.ja?.outlets.find((o) => o.outlet.id === 'ja_far')?.distanceKm).toBeCloseTo(0, 5)
  })
})

describe('basicOutlook (temporary until #39)', () => {
  it('uses the newest row: old rows are unknown, out-of-stock rows are recently_out', () => {
    const o = basicOutlook([row('a', 'in_stock', 100), row('b', 'out_of_stock', 30), row('b', 'in_stock', 50), row('c', 'in_stock', null)], NOW)
    expect(o('a', K)).toMatchObject({ outlook: 'unknown', confidence: 'UNKNOWN', strength: null })
    expect(o('b', K)).toMatchObject({ outlook: 'recently_out', confidence: 'ESTIMATED', newest: { source: 'counter_tap', ts: ago(30) } })
    expect(o('c', K)).toMatchObject({ outlook: 'unknown', newest: null })
    expect(o('zzz', K).outlook).toBe('unknown')
    expect(o('a', null).outlook).toBe('unknown')
  })
})
