import { describe, expect, it } from 'vitest'
import { fileURLToPath } from 'node:url'
import { readFileSync } from 'node:fs'
import { buildMedicinePlan } from '../core/cascade'
import { badgeKind } from '../core/stockScore'
import type { CompositionKey } from '../core/types'
import { BUNDLE_FILES, parseBundle } from '../data'
import { toRow } from '../data/counterTaps'
import type { BundleFiles } from '../data/loadBundle'
import { buildPlanContext } from './plan'

/** Demo counter mode (#33) feeds the patient plan: a counter tap is the newest VERIFIED evidence, tagged Demo. */

const NOW = new Date('2026-12-09T06:00:00Z')
const BALRAMPUR = 'govt_osm_way_212503396'
const AMLO = 'amlodipine_besilate:5:mg|tablet|IR' as CompositionKey

const files = Object.fromEntries(
  Object.entries(BUNDLE_FILES).map(([key, file]) => [
    key,
    JSON.parse(readFileSync(fileURLToPath(new URL(`../../public/data/${file}`, import.meta.url)), 'utf8')),
  ]),
) as unknown as BundleFiles
const bundle = parseBundle(files, NOW)
const facility = bundle.outletById.get(BALRAMPUR)!
const amlopres = bundle.byKey.get(AMLO)!.find((p) => p.name === 'Amlopres 5 Tablet')!

describe('counter taps in the patient plan (#33)', () => {
  it('without a tap: the demo counter shows Amlopres as available', () => {
    const plan = buildMedicinePlan({ rxLineId: 'l1', product: amlopres }, buildPlanContext(bundle, facility, NOW, [], []))
    expect(badgeKind(plan.govt.counter!.outlook)).toBe('available')
  })

  it('a counter "Out" tap just now flips it to reported out, VERIFIED, from the counter, with the Demo source', () => {
    const tap = toRow({ outletId: BALRAMPUR, key: AMLO, status: 'out_of_stock', ts: NOW.toISOString() })
    const plan = buildMedicinePlan({ rxLineId: 'l1', product: amlopres }, buildPlanContext(bundle, facility, NOW, [], [tap]))
    const counter = plan.govt.counter!
    expect(counter.outlook).toMatchObject({ outlook: 'recently_out', confidence: 'VERIFIED', newest: { source: 'counter_tap', dataSource: 'counter_mode' } })
    expect(badgeKind(counter.outlook)).toBe('reported_out')
    // the counter row is the primary evidence row, and it is not a live sheet -> the Demo tag shows
    expect(counter.stock).toMatchObject({ verificationSource: 'counter_tap', dataSource: 'counter_mode' })
  })

  it('a tap at another outlet changes nothing here', () => {
    const tap = toRow({ outletId: 'ja_PMBJK03980', key: AMLO, status: 'out_of_stock', ts: NOW.toISOString() })
    const plan = buildMedicinePlan({ rxLineId: 'l1', product: amlopres }, buildPlanContext(bundle, facility, NOW, [], [tap]))
    expect(badgeKind(plan.govt.counter!.outlook)).toBe('available')
  })
})
