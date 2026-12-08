import { describe, expect, it } from 'vitest'
import { fileURLToPath } from 'node:url'
import { readFileSync } from 'node:fs'
import type { Product } from '../core/types'
import { BUNDLE_FILES, parseBundle } from '../data'
import type { BundleFiles } from '../data/loadBundle'
import { buildNameIndex, search } from '../core/nameMatcher'
import { checkStrip } from '../core/stripCheck'
import { remainingLines, replan } from '../core/planner'
import { buildPlan, buildPlanContext } from './plan'

/**
 * The demo path, checked end to end against the real bundle and the real cascade
 * (#12 buildMedicinePlan, #11 govtFree, #39 stockScore).
 * These assert the rules that must never break, not cosmetics.
 */

const NOW = new Date('2026-12-09T06:00:00Z')
const BALRAMPUR = 'govt_osm_way_212503396'

function readBundle() {
  const files = Object.fromEntries(
    Object.entries(BUNDLE_FILES).map(([key, file]) => [
      key,
      JSON.parse(readFileSync(fileURLToPath(new URL(`../../public/data/${file}`, import.meta.url)), 'utf8')),
    ]),
  ) as unknown as BundleFiles
  return parseBundle(files, NOW)
}

const bundle = readBundle()
const facility = bundle.outletById.get(BALRAMPUR)

function planFor(productIds: string[]) {
  if (!facility) throw new Error('demo facility missing from the bundle')
  const lines = productIds.map((id, i) => {
    const chosen = bundle.byId.get(id)
    if (!chosen) throw new Error(`demo product ${id} missing from the bundle`)
    return { id: `rx_${i}`, chosen: chosen as Product }
  })
  return buildPlan(bundle, facility, lines, NOW)
}

describe('demo plan at Balrampur Hospital', () => {
  it('has the demo facility, at District Hospital level, with its campus Kendra', () => {
    expect(facility).toBeTruthy()
    expect(facility?.level).toBe('DH')
    expect(facility?.lowCostOnCampus?.some((c) => c.kind === 'ja')).toBe(true)
  })

  it('does not claim metformin 500 SR is free — NLEM lists the IR, not the SR', () => {
    const [line] = planFor(['p_15042'])
    expect(line?.product.releaseType).toBe('SR')
    expect(line?.govt.listed).toBe(false)
    expect(line?.govt.match).toBeNull()
  })

  it('offers only same-key alternatives, so SR never becomes IR', () => {
    const [line] = planFor(['p_15042'])
    expect(line?.ja?.product.key).toBe(line?.product.key)
    expect(line?.ja?.product.releaseType).toBe('SR')
  })

  it('shows amlodipine 5 mg as listed free at this level', () => {
    const [line] = planFor(['p_1721'])
    expect(line?.govt.listed).toBe(true)
    expect(line?.govt.match).toBe('exact')
    expect(line?.govt.askFor.genericName).toContain('Amlodipine')
    expect(line?.govt.askFor.release).toBe('IR')
  })

  it('hard-stops levothyroxine: no alternatives in any tier', () => {
    const [line] = planFor(['p_33839'])
    expect(line?.hardStop).toBe(true)
    expect(line?.ja).toBeNull()
    expect(line?.private).toBeNull()
    expect(line?.govt.askFor.jaProductName).toBeNull()
  })

  it('never invents a price: a missing price stays null', () => {
    const lines = planFor(['p_15042', 'p_1721', 'p_32626', 'p_19307'])
    for (const line of lines) {
      expect(line.private?.ceilingPpu ?? null).toBeNull()
      if (line.ja && line.ja.ppu !== null) expect(line.ja.ppu).toBeGreaterThan(0)
      if (line.ja && line.ja.saving !== null) expect(line.ja.saving).toBeGreaterThan(0)
    }
  })

  it('ranks outlets without reordering the tiers', () => {
    const [line] = planFor(['p_32626'])
    expect(line?.ja?.outlets.length).toBeGreaterThan(0)
    // Every ranked outlet carries an outlook, and an outlook with no evidence stays UNKNOWN.
    for (const ranked of line?.ja?.outlets ?? []) {
      if (!ranked.outlook.newest) expect(ranked.outlook.confidence).toBe('UNKNOWN')
    }
  })

  it('builds a line for every confirmed medicine, in order', () => {
    const ids = ['p_15042', 'p_1721', 'p_32626', 'p_19307', 'p_33839']
    const lines = planFor(ids)
    expect(lines).toHaveLength(ids.length)
    expect(lines.map((l) => l.product.id)).toEqual(ids)
    expect(lines.every((l) => l.status === 'pending')).toBe(true)
  })
})

describe('demo prescription on S3 (human gate 1)', () => {
  const index = buildNameIndex(bundle.products)
  const written = ['p_15042', 'p_1721', 'p_32626', 'p_19307', 'p_33839']

  it('offers a real top-3 shortlist that contains the medicine written on the slip', () => {
    for (const id of written) {
      const product = bundle.byId.get(id)
      expect(product, id).toBeTruthy()
      const shortlist = search(product!.name, index, 3)
      expect(shortlist.length, product!.name).toBeGreaterThan(0)
      expect(shortlist.length).toBeLessThanOrEqual(3)
      expect(shortlist.map((p) => p.id), product!.name).toContain(id)
    }
  })
})

describe('S11 strip check on the real bundle (#44)', () => {
  it('covers at least one CDSCO month and carries the demo rows with fictional makers', () => {
    expect(bundle.nsq.months.length).toBeGreaterThan(0)
    expect(bundle.nsq.rows.some((r) => r.demo)).toBe(true)
  })

  it('flags the demo strip by batch + product, and never flags an unknown batch', () => {
    const demo = bundle.nsq.rows.find((r) => r.demo)!
    const hit = checkStrip({ product: demo.product, batchNo: demo.batchNo, manufacturer: '' }, bundle.nsq)
    expect(hit.result).toBe('flagged')
    const miss = checkStrip({ product: demo.product, batchNo: 'ZZ00000', manufacturer: '' }, bundle.nsq)
    expect(miss.result).toBe('no_match')
    expect(miss.monthsChecked).toEqual(bundle.nsq.months)
  })
})

describe('S6 re-plan on the real bundle (#21)', () => {
  it('re-plans Telma "Not given" to Jan Aushadhi first; private never before JA; hard stops never in a stop', () => {
    const lines = planFor(['p_32626', 'p_33839']).map((l) => ({ ...l, status: 'not_got' as const }))
    const ctx = buildPlanContext(bundle, facility ?? null, NOW, [], [])
    const result = replan(remainingLines(lines), ctx)

    const tiers = result.stops.map((s) => s.tier)
    expect(tiers.indexOf('private') === -1 || tiers.lastIndexOf('jan_aushadhi') < tiers.indexOf('private')).toBe(true)
    const telmaStop = result.stops.find((s) => s.lines.some((l) => l.rxLineId === lines[0]!.rxLineId))
    if (telmaStop) expect(telmaStop.tier).toBe('jan_aushadhi')
    const thyronormId = lines[1]!.rxLineId
    expect(result.stops.some((s) => s.lines.some((l) => l.rxLineId === thyronormId))).toBe(false)
    expect(result.hardStops).toContain(thyronormId)
  })
})
