// The scripted demo path (data/demo/demo_cases.json) through the real bundle + cascade (#12, #30).
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'
import { buildMedicinePlan, type CascadeContext } from '@/core/cascade'
import { badgeKind, makeOutlookOf } from '@/core/stockScore'
import type { CompositionKey } from '@/core/types'
import { BUNDLE_FILES, parseBundle, type BundleFiles } from './loadBundle'

const read = (rel: string): unknown => JSON.parse(readFileSync(fileURLToPath(new URL(`../../${rel}`, import.meta.url)), 'utf-8'))
const NOW = new Date('2026-12-09T07:30:00.000Z')
const files = Object.fromEntries(Object.entries(BUNDLE_FILES).map(([part, f]) => [part, read(`public/data/${f}`)])) as unknown as BundleFiles
const b = parseBundle(files, NOW)
const cases = read('data/demo/demo_cases.json') as {
  facility: string; campusKendra: string; nearbyKendra: string
  lines: { key: string; brand: string | null; brandProductId: string | null; jaProductId: string | null }[]
}
const facility = b.outletById.get(cases.facility)!
const ctx: CascadeContext = {
  facility, location: null, byKey: b.byKey, outlets: b.outlets, outletById: b.outletById, freeLists: b.freeLists,
  stock: b.stock, outlookOf: makeOutlookOf({ stock: b.stock, demoSignals: b.radarSeed, now: NOW }), now: NOW,
}
const planFor = (key: string) => {
  const line = cases.lines.find((l) => l.key === key)!
  const product = line.brandProductId ? b.byId.get(line.brandProductId)! : b.byId.get(line.jaProductId!)!
  return buildMedicinePlan({ rxLineId: key, product }, ctx)
}

describe('demo path at Balrampur Hospital (real bundle)', () => {
  it('uses the real facility with its on-campus Kendra', () => {
    expect(facility.level).toBe('DH')
    expect(facility.lowCostOnCampus?.some((c) => c.outletId === cases.campusKendra)).toBe(true)
  })

  it('Glycomet 500 SR: not on the free list (NLEM lists 500 IR); JA alternative is the SR generic only', () => {
    const p = planFor('metformin_hcl:500:mg|tablet|SR')
    expect(p.govt.listed).toBe(false)
    expect(p.ja?.product.key).toBe('metformin_hcl:500:mg|tablet|SR')
    expect(p.ja?.outlets[0]?.outlet.id).toBe(cases.campusKendra)
  })

  it('Amlopres 5: listed free; the counter is "recently in" and VERIFIED', () => {
    const p = planFor('amlodipine_besilate:5:mg|tablet|IR')
    expect(p.govt).toMatchObject({ listed: true, match: 'exact' })
    expect(p.govt.counter?.outlook).toMatchObject({ outlook: 'recently_in', confidence: 'VERIFIED' })
    expect(badgeKind(p.govt.counter!.outlook)).toBe('available')
  })

  it('Telma 40: listed free, counter reported out; campus Kendra has it', () => {
    const p = planFor('telmisartan:40:mg|tablet|IR')
    expect(p.govt.listed).toBe(true)
    expect(p.govt.counter?.outlook.outlook).toBe('recently_out')
    expect(badgeKind(p.govt.counter!.outlook)).toBe('reported_out')
    // the radar seed's "Not given" taps at Balrampur show up as an evidence line
    expect(p.govt.counter!.outlook.lines.some((l) => l.startsWith('patients_not_given|'))).toBe(true)
    expect(p.ja?.outlets[0]).toMatchObject({ outlet: { id: cases.campusKendra }, outlook: { outlook: 'recently_in' } })
    expect(p.ja?.saving).toBeGreaterThan(0)
  })

  it('Lipvas 10: campus Kendra out; the nearby Kendra is in stock (older report)', () => {
    const p = planFor('atorvastatin_calcium:10:mg|tablet|IR')
    expect(p.ja?.outlets[0]).toMatchObject({ outlet: { id: cases.campusKendra }, outlook: { outlook: 'recently_out' } })
    const near = p.ja?.outlets.find((o) => o.outlet.id === cases.nearbyKendra)
    expect(near?.stock?.status).toBe('in_stock')
  })

  it('Thyronorm 50 mcg: hard stop, no alternatives', () => {
    const p = planFor('levothyroxine_sodium:50:mcg|tablet|IR')
    expect(p).toMatchObject({ hardStop: true, ja: null, private: null })
  })

  it('pantoprazole 40 tablet: not on the free list -> Jan Aushadhi', () => {
    const p = planFor('pantoprazole_sodium:40:mg|tablet|DR')
    expect(p.govt.listed).toBe(false)
    expect(p.ja?.product.kind).toBe('ja')
  })

  it('every demo key exists in the bundle', () => {
    for (const l of cases.lines) expect(b.byKey.has(l.key as CompositionKey), l.key).toBe(true)
  })
})
