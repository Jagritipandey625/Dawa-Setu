import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'
import {
  badgeKind,
  makeOutlookOf,
  MIN_EVIDENCE,
  parseEvidenceLine,
  rowEvidence,
  scoreStock,
  signalEvidence,
  type Evidence,
} from './stockScore'
import type { CompositionKey, Confidence, Outlook, PatientSignal, StockRow } from './types'

const NOW = new Date('2026-12-09T07:30:00.000Z')
const ago = (h: number) => new Date(NOW.getTime() - h * 3_600_000).toISOString()
const K = 'telmisartan:40:mg|tablet|IR' as CompositionKey
const ev = (status: Evidence['status'], h: number | null, verificationSource: Evidence['verificationSource'], dataSource?: Evidence['dataSource']): Evidence => ({
  status, ts: h === null ? null : ago(h), verificationSource, ...(dataSource ? { dataSource } : {}),
})
const tap = (status: PatientSignal['status'], h: number, facilityId = 'govt_dh', key = K): PatientSignal => ({ facilityId, key, status, ts: ago(h), source: 'patient_tap' })

describe('scoreStock (#39, PLAN §6.9)', () => {
  it('T25: outlet sheet in_stock 3 h ago, no taps -> recently_in, VERIFIED, "Available"', () => {
    const o = scoreStock([ev('in_stock', 3, 'outlet_sheet', 'sample_sheet')], NOW)
    expect(o).toMatchObject({ outlook: 'recently_in', confidence: 'VERIFIED', strength: 2, newest: { source: 'outlet_sheet', ts: ago(3), dataSource: 'sample_sheet' } })
    expect(o.lines).toEqual([`sheet|${ago(3)}`])
    expect(badgeKind(o)).toBe('available')
  })

  it('T26: sheet in_stock 40 h ago + 2 patient "Not given" today -> recently_out, ESTIMATED', () => {
    const o = scoreStock([ev('in_stock', 40, 'outlet_sheet'), ev('out_of_stock', 2, 'patient_report'), ev('out_of_stock', 3, 'patient_report')], NOW)
    expect(o).toMatchObject({ outlook: 'recently_out', confidence: 'ESTIMATED', newest: { source: 'patient_report', ts: ago(2) } })
    expect(o.lines).toEqual([`sheet|${ago(40)}`, 'patients_not_given|2'])
    expect(badgeKind(o)).toBe('reported_out')
  })

  it('T27: one patient tap only, 1 h ago -> outlook as tapped, ESTIMATED (never VERIFIED)', () => {
    const got = scoreStock([ev('in_stock', 1, 'patient_report')], NOW)
    expect(got).toMatchObject({ outlook: 'recently_in', confidence: 'ESTIMATED', strength: 1, lines: ['patients_got|1'] })
    expect(badgeKind(got)).toBe('possibly_available')
    expect(scoreStock([ev('out_of_stock', 1, 'patient_report')], NOW).outlook).toBe('recently_out')
    // many fresh patient taps are still never VERIFIED
    const many = scoreStock(Array.from({ length: 10 }, () => ev('in_stock', 0.5, 'patient_report')), NOW)
    expect(many.confidence).toBe('ESTIMATED')
    expect(badgeKind(many)).not.toBe('available')
  })

  it('T28: no evidence, or all older than 72 h / no timestamp -> unknown, UNKNOWN, "Stock not known"', () => {
    for (const list of [[], [ev('in_stock', 73, 'outlet_sheet'), ev('in_stock', 100, 'counter_tap')], [ev('in_stock', null, 'counter_tap')], [{ ...ev('in_stock', 1, 'counter_tap'), ts: 'not a date' }]]) {
      const o = scoreStock(list, NOW)
      expect(o).toEqual({ outlook: 'unknown', confidence: 'UNKNOWN', strength: null, newest: null, lines: [] })
      expect(badgeKind(o)).toBe('unknown')
    }
  })

  it('T29: equal in and out weight -> mixed, never "Available"', () => {
    const o = scoreStock([ev('in_stock', 2, 'counter_tap'), ev('out_of_stock', 2, 'outlet_sheet')], NOW)
    expect(o).toMatchObject({ outlook: 'mixed', confidence: 'VERIFIED' })
    expect(badgeKind(o)).toBe('mixed')
  })

  it('weak evidence below MIN_EVIDENCE is unknown but keeps its newest piece and strength', () => {
    const o = scoreStock([ev('in_stock', 40, 'patient_report')], NOW) // 0.5 x 0.5^(40/12) ~ 0.05
    expect(0.5 * 0.5 ** (40 / 12)).toBeLessThan(MIN_EVIDENCE)
    expect(o).toMatchObject({ outlook: 'unknown', confidence: 'ESTIMATED', strength: 1 })
    expect(badgeKind(o)).toBe('unknown')
  })

  it('a named-source row anywhere inside 72 h still counts ("Possibly available · 30 h ago")', () => {
    const o = scoreStock([ev('in_stock', 70, 'outlet_sheet')], NOW)
    expect(o).toMatchObject({ outlook: 'recently_in', confidence: 'ESTIMATED' })
    expect(badgeKind(o)).toBe('possibly_available')
  })

  it('recency decides: a fresh counter "out" beats an older sheet "in"', () => {
    const o = scoreStock([ev('in_stock', 30, 'outlet_sheet'), ev('out_of_stock', 1, 'counter_tap')], NOW)
    expect(o).toMatchObject({ outlook: 'recently_out', confidence: 'VERIFIED', newest: { source: 'counter_tap' } })
    expect(o.lines).toEqual([`counter|${ago(1)}`, `sheet|${ago(30)}`])
  })

  it('strength buckets 1-5 by summed weight', () => {
    const n = (k: number) => scoreStock(Array.from({ length: k }, () => ev('in_stock', 0, 'patient_report')), NOW).strength
    expect([n(1), n(2), n(4), n(6)]).toEqual([2, 3, 4, 5])
    expect(scoreStock([ev('in_stock', 0, 'counter_tap'), ev('in_stock', 0, 'outlet_sheet')], NOW).strength).toBe(4)
    expect(scoreStock([ev('in_stock', 30, 'counter_tap')], NOW).strength).toBe(1)
  })

  it('a newer counter tap (or sheet row) replaces the older one from the same source; patient taps all count', () => {
    // counter said "in" 2 h ago, the same counter says "out" now -> out, not mixed
    const o = scoreStock([ev('in_stock', 2, 'counter_tap'), ev('out_of_stock', 0, 'counter_tap')], NOW)
    expect(o).toMatchObject({ outlook: 'recently_out', confidence: 'VERIFIED', strength: 3 })
    expect(o.lines).toEqual([`counter|${ago(0)}`])
    expect(scoreStock([ev('out_of_stock', 5, 'outlet_sheet'), ev('in_stock', 1, 'outlet_sheet')], NOW).outlook).toBe('recently_in')
    // two different named sources still weigh against each other (T29)
    expect(scoreStock([ev('in_stock', 2, 'counter_tap'), ev('out_of_stock', 2, 'outlet_sheet')], NOW).outlook).toBe('mixed')
    // patient taps are separate events
    expect(scoreStock([ev('in_stock', 1, 'patient_report'), ev('out_of_stock', 2, 'patient_report'), ev('out_of_stock', 3, 'patient_report')], NOW).lines).toEqual(['patients_got|1', 'patients_not_given|2'])
  })

  it('at most 3 lines; patient counts only for the last 24 h; missing dataSource is treated as demo', () => {
    const o = scoreStock([
      ev('in_stock', 1, 'outlet_sheet'), ev('in_stock', 2, 'counter_tap'), ev('in_stock', 3, 'patient_report'),
      ev('out_of_stock', 4, 'patient_report'), ev('out_of_stock', 30, 'patient_report'),
    ], NOW)
    expect(o.lines).toEqual([`sheet|${ago(1)}`, `counter|${ago(2)}`, 'patients_got|1'])
    expect(o.newest?.dataSource).toBe('simulated')
  })

  it('on a timestamp tie the named source is the newest piece (VERIFIED), future timestamps count as now', () => {
    const o = scoreStock([ev('in_stock', 1, 'patient_report'), ev('in_stock', 1, 'counter_tap')], NOW)
    expect(o.newest?.source).toBe('counter_tap')
    expect(o.confidence).toBe('VERIFIED')
    expect(scoreStock([ev('in_stock', -2, 'counter_tap')], NOW)).toMatchObject({ outlook: 'recently_in', confidence: 'VERIFIED' })
  })
})

describe('badgeKind', () => {
  it('"available" only for recently_in + VERIFIED', () => {
    const outlooks: Outlook[] = ['recently_in', 'recently_out', 'mixed', 'unknown']
    const confidences: Confidence[] = ['VERIFIED', 'ESTIMATED', 'UNKNOWN']
    for (const outlook of outlooks)
      for (const confidence of confidences)
        expect(badgeKind({ outlook, confidence }) === 'available').toBe(outlook === 'recently_in' && confidence === 'VERIFIED')
    expect(badgeKind({ outlook: 'recently_in', confidence: 'UNKNOWN' })).toBe('unknown')
  })
})

describe('parseEvidenceLine', () => {
  it('parses the four kinds and rejects anything else', () => {
    expect(parseEvidenceLine(`sheet|${ago(1)}`)).toEqual({ kind: 'sheet', ts: ago(1) })
    expect(parseEvidenceLine(`counter|${ago(2)}`)).toEqual({ kind: 'counter', ts: ago(2) })
    expect(parseEvidenceLine('patients_got|2')).toEqual({ kind: 'patients_got', count: 2 })
    expect(parseEvidenceLine('patients_not_given|3')).toEqual({ kind: 'patients_not_given', count: 3 })
    for (const bad of ['patients_got|0', 'patients_got|x', 'sheet', 'other|1', '']) expect(parseEvidenceLine(bad)).toBeNull()
  })
})

describe('evidence adapters and makeOutlookOf', () => {
  const row: StockRow = { outletId: 'govt_dh', key: K, status: 'in_stock', lastUpdatedAt: ago(30), verificationSource: 'outlet_sheet', dataSource: 'simulated' }

  it('rowEvidence / signalEvidence map fields; signals filter by facility and key', () => {
    expect(rowEvidence(row)).toEqual({ status: 'in_stock', ts: ago(30), verificationSource: 'outlet_sheet', dataSource: 'simulated' })
    const ev2 = signalEvidence([tap('got', 1), tap('not_given', 2), tap('got', 1, 'other'), tap('got', 1, 'govt_dh', 'x' as CompositionKey)], 'govt_dh', K, 'simulated')
    expect(ev2.map((e) => e.status)).toEqual(['in_stock', 'out_of_stock'])
    expect(ev2[0]).toMatchObject({ verificationSource: 'patient_report', dataSource: 'simulated' })
  })

  it('combines rows, demo taps and live taps per outlet + key', () => {
    const outlookOf = makeOutlookOf({ stock: [row], demoSignals: [tap('not_given', 2)], liveSignals: [tap('not_given', 0.2)], liveSignalSource: 'counter_mode', now: NOW })
    expect(outlookOf('govt_dh', K)).toMatchObject({ outlook: 'recently_out', confidence: 'ESTIMATED', newest: { dataSource: 'counter_mode' } })
    expect(outlookOf('govt_dh', null).outlook).toBe('unknown')
    expect(outlookOf('nowhere', K).outlook).toBe('unknown')
    expect(makeOutlookOf({ stock: [], liveSignals: [tap('got', 1)], now: NOW })('govt_dh', K).newest?.dataSource).toBe('simulated')
  })
})

describe('purity', () => {
  it('stockScore.ts never reads the clock', () => {
    const src = readFileSync(fileURLToPath(new URL('./stockScore.ts', import.meta.url)), 'utf-8')
    expect(src).not.toMatch(/Date\.now\(|new Date\(\)/)
  })
})
