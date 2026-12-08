import { describe, expect, it } from 'vitest'
import { indexStock } from './cascade'
import { comparePrimary, mergeStock, primaryRow } from './stockMerge'
import { makeOutlookOf } from './stockScore'
import type { CompositionKey, StockRow } from './types'

const NOW = new Date('2026-12-09T06:00:00.000Z')
const K = 'telmisartan:40:mg|tablet|IR' as CompositionKey
const K2 = 'amlodipine_besilate:5:mg|tablet|IR' as CompositionKey
const ago = (h: number) => new Date(NOW.getTime() - h * 3600_000).toISOString()
const row = (over: Partial<StockRow>): StockRow => ({
  outletId: 'ja_1', key: K, status: 'in_stock', lastUpdatedAt: ago(1), verificationSource: 'outlet_sheet', dataSource: 'simulated', ...over,
})

describe('stockMerge (#38, PLAN §6.10)', () => {
  it('T35: live sheet row + older demo row for the same outlet/key -> live row is primary; both stay evidence', () => {
    const demo = row({ status: 'out_of_stock', lastUpdatedAt: ago(30), verificationSource: 'counter_tap', dataSource: 'simulated' })
    const live = row({ status: 'in_stock', lastUpdatedAt: ago(2), verificationSource: 'outlet_sheet', dataSource: 'live_sheet' })
    const merged = mergeStock({ demo: [demo], live: [live] })
    expect(merged).toEqual([live, demo])
    expect(indexStock(merged).get(`ja_1|${K}`)?.[0]).toBe(live)
    expect(primaryRow(merged)).toBe(live)
    // both pieces reach the confidence engine: the evidence lines name the sheet AND the older demo counter tap
    const outlook = makeOutlookOf({ stock: merged, now: NOW })('ja_1', K)
    expect(outlook.outlook).toBe('recently_in')
    expect(outlook.confidence).toBe('VERIFIED')
    expect(outlook.newest).toMatchObject({ source: 'outlet_sheet', dataSource: 'live_sheet' })
    expect(outlook.lines).toEqual([`sheet|${live.lastUpdatedAt}`, `counter|${demo.lastUpdatedAt}`])
  })

  it('precedence is live sheet -> counter tap -> demo, even when a lower one is newer; then newest', () => {
    const sheet = row({ lastUpdatedAt: ago(5), dataSource: 'sample_sheet' })
    const counter = row({ lastUpdatedAt: ago(1), verificationSource: 'counter_tap', dataSource: 'counter_mode', status: 'out_of_stock' })
    const demoNew = row({ lastUpdatedAt: ago(0.5), verificationSource: 'counter_tap' })
    const demoOld = row({ lastUpdatedAt: ago(9), verificationSource: 'patient_report' })
    const demoNull = row({ lastUpdatedAt: null })
    expect(mergeStock({ demo: [demoNull, demoOld, demoNew], live: [sheet], counter: [counter] })).toEqual([sheet, counter, demoNew, demoOld, demoNull])
    expect([demoNull, counter, sheet].sort(comparePrimary)).toEqual([sheet, counter, demoNull])
  })

  it('a newer row of the same feed replaces the older one; patient reports all stay; demo rows are never dropped', () => {
    const oldTap = row({ lastUpdatedAt: ago(4), verificationSource: 'counter_tap', dataSource: 'counter_mode', status: 'in_stock' })
    const newTap = row({ lastUpdatedAt: ago(1), verificationSource: 'counter_tap', dataSource: 'counter_mode', status: 'out_of_stock' })
    const p1 = row({ lastUpdatedAt: ago(2), verificationSource: 'patient_report', dataSource: 'counter_mode' })
    const p2 = row({ lastUpdatedAt: ago(3), verificationSource: 'patient_report', dataSource: 'counter_mode' })
    const demoA = row({ lastUpdatedAt: ago(2), verificationSource: 'counter_tap' })
    const demoB = row({ lastUpdatedAt: ago(6), verificationSource: 'counter_tap' })
    const merged = mergeStock({ demo: [demoA, demoB], counter: [oldTap, newTap, p1, p2] })
    expect(merged).not.toContain(oldTap)
    expect(merged).toEqual(expect.arrayContaining([newTap, p1, p2, demoA, demoB]))
    expect(merged).toHaveLength(5)
    expect(merged[0]).toBe(newTap)
  })

  it('keeps every dataSource as it came (Demo tagging): only live_sheet stays live_sheet', () => {
    const merged = mergeStock({
      demo: [row({ key: K2 })],
      live: [row({ dataSource: 'sample_sheet' }), row({ outletId: 'pvt_9', dataSource: 'live_sheet' })],
      counter: [row({ outletId: 'govt_1', verificationSource: 'counter_tap', dataSource: 'counter_mode' })],
    })
    expect(merged.map((r) => `${r.outletId}:${r.dataSource}`).sort()).toEqual(['govt_1:counter_mode', 'ja_1:sample_sheet', 'ja_1:simulated', 'pvt_9:live_sheet'])
  })

  it('demo stock alone passes through unchanged (and is a copy)', () => {
    const demo = [row({ key: K2 }), row({})]
    const merged = mergeStock({ demo })
    expect(merged).toEqual(demo)
    expect(merged).not.toBe(demo)
    expect(primaryRow([])).toBeNull()
  })
})
