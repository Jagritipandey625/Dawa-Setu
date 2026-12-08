import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'
import { strings } from '@/i18n/strings'
import { checkStrip, makerSimilarity, normalizeBatch, productSimilarity, stripMissing, type NsqLists } from './stripCheck'
import type { NsqRecord } from './types'

const row = (over: Partial<NsqRecord>): NsqRecord => ({
  product: 'Paracetamol Tablets IP 500 mg',
  batchNo: 'KFP25B114',
  manufacturer: 'Kesarbagh Formulations Pvt. Ltd.',
  mfgDate: '02/2026',
  expDate: '01/2028',
  reason: 'Dissolution',
  lab: null,
  category: 'NSQ',
  alertMonth: '2026-10',
  sourceUrl: 'demo',
  demo: true,
  ...over,
})

const PARA = row({})
const AMOX = row({ product: 'Amoxycillin Capsules IP 500 mg', batchNo: 'CHL2604A', manufacturer: 'Charbagh Healthline Labs', reason: 'Assay' })
// a real-format row: CDSCO prints "Name ,address"; same batch as PARA but another product and maker
const OTHER = row({ product: 'Cetirizine Tablets IP 10 mg', batchNo: 'KFP-25B114', manufacturer: 'Gomti Lifesciences Pvt. Ltd. ,Plot 4, Some Estate',
  alertMonth: '2026-08', sourceUrl: 'https://cdscoonline.gov.in/CDSCO/viewPublicNSQDrug', demo: false })
const SPUR = row({ product: 'Lactic Acid Bacillus Tablets (120 M) (Sporlac-DS)', batchNo: 'BDS25003', manufacturer: 'Under Investigation',
  category: 'spurious', alertMonth: '2026-09', demo: false })
const NSQ: NsqLists = { months: ['2026-08', '2026-09', '2026-10'], rows: [PARA, AMOX, OTHER, SPUR] }

describe('normalizeBatch', () => {
  it('ignores case, spaces, dashes, slashes, dots and a "Batch No." prefix', () => {
    expect(normalizeBatch('kfp 25-b114')).toBe('KFP25B114')
    expect(normalizeBatch('B.No.: KFP25B114')).toBe('KFP25B114')
    expect(normalizeBatch('Batch No KFP25B114')).toBe('KFP25B114')
    expect(normalizeBatch('R/0500/347')).toBe('R0500347')
    expect(normalizeBatch('  ')).toBe('')
    expect(normalizeBatch(null)).toBe('')
  })
  it('fixes O/0 and I/1 only next to digits, and keeps a batch that starts with B', () => {
    expect(normalizeBatch('KFP25B1I4')).toBe('KFP25B114')
    expect(normalizeBatch('CHL26O4A')).toBe('CHL2604A')
    expect(normalizeBatch('2OO5')).toBe('2005')
    expect(normalizeBatch('OT-252343')).toBe('OT252343') // O before a letter stays a letter
    expect(normalizeBatch('BDS25003')).toBe('BDS25003')
  })
})

describe('fuzzy product and maker agreement', () => {
  it('product: a short or OCR-noisy name agrees with the listed name', () => {
    expect(productSimilarity('Paracetamol 500', PARA.product)).toBeGreaterThanOrEqual(0.6)
    expect(productSimilarity('Paracetarnol tab', PARA.product)).toBeGreaterThanOrEqual(0.6)
    expect(productSimilarity('Sporlac-DS', SPUR.product)).toBeGreaterThanOrEqual(0.6)
    expect(productSimilarity('Cetirizine 10', PARA.product)).toBeLessThan(0.6)
  })
  it('maker: the distinctive name decides; trade words and placeholders never agree', () => {
    expect(makerSimilarity('Kesarbagh Formulations', PARA.manufacturer)).toBeGreaterThanOrEqual(0.6)
    expect(makerSimilarity('M/s Kesarbag', PARA.manufacturer)).toBeGreaterThanOrEqual(0.6)
    expect(makerSimilarity('Gomti Lifesciences', OTHER.manufacturer)).toBeGreaterThanOrEqual(0.6)
    expect(makerSimilarity('Formulations Pvt Ltd', PARA.manufacturer)).toBe(0)
    expect(makerSimilarity('Saryu Remedies Lucknow', PARA.manufacturer)).toBeLessThan(0.6)
    expect(makerSimilarity('Under Investigation', SPUR.manufacturer)).toBe(0)
  })
})

describe('checkStrip (#43, PLAN §6.11)', () => {
  it('T31: batch + product match an NSQ row -> flagged with that row', () => {
    const r = checkStrip({ product: 'Paracetamol 500', batchNo: 'kfp25b114', manufacturer: '' }, NSQ)
    expect(r).toEqual({ result: 'flagged', matches: [PARA], monthsChecked: NSQ.months })
  })

  it('T31b: batch + maker (no product) also flags; OCR look-alikes in the batch still match', () => {
    const r = checkStrip({ batchNo: 'KFP 25B1I4', manufacturer: 'Kesarbagh Formulations' }, NSQ)
    expect(r.result).toBe('flagged')
    expect(r.matches).toEqual([PARA])
  })

  it('T32: batch matches but product and maker both differ -> no_match (batch alone never flags)', () => {
    const r = checkStrip({ product: 'Azithromycin 500', batchNo: 'KFP25B114', manufacturer: 'Saryu Remedies Lucknow' }, NSQ)
    expect(r).toEqual({ result: 'no_match', matches: [], monthsChecked: NSQ.months })
  })

  it('a maker given only as trade words does not flag', () => {
    expect(checkStrip({ batchNo: 'KFP25B114', manufacturer: 'Formulations Pvt Ltd' }, NSQ).result).toBe('no_match')
  })

  it('two rows with the same batch: only the one whose product agrees is returned, newest first when several agree', () => {
    expect(checkStrip({ product: 'Cetirizine 10 mg', batchNo: 'KFP25B114' }, NSQ).matches).toEqual([OTHER])
    const both = checkStrip({ product: 'Paracetamol', manufacturer: 'Gomti Lifesciences', batchNo: 'KFP25B114' }, NSQ)
    expect(both.matches.map((m) => m.alertMonth)).toEqual(['2026-10', '2026-08'])
  })

  it('spurious rows match on product; their "Under Investigation" maker never does', () => {
    expect(checkStrip({ product: 'Sporlac DS', batchNo: 'BDS25003' }, NSQ).matches).toEqual([SPUR])
    expect(checkStrip({ manufacturer: 'Under Investigation', batchNo: 'BDS25003' }, NSQ).result).toBe('no_match')
  })

  it('T33: batch only -> need_more (and no rows are returned even though the batch is listed)', () => {
    const r = checkStrip({ batchNo: 'KFP25B114', product: ' ', manufacturer: null }, NSQ)
    expect(r).toEqual({ result: 'need_more', matches: [], monthsChecked: NSQ.months })
    expect(stripMissing({ batchNo: 'KFP25B114' })).toEqual(['productOrMaker'])
  })

  it('no batch -> need_more, and stripMissing says what to ask for', () => {
    expect(checkStrip({ product: 'Paracetamol 500' }, NSQ).result).toBe('need_more')
    expect(stripMissing({ product: 'Paracetamol 500', batchNo: ' - ' })).toEqual(['batchNo'])
    expect(stripMissing({})).toEqual(['batchNo', 'productOrMaker'])
    expect(stripMissing({ batchNo: 'X1', manufacturer: 'Any' })).toEqual([])
  })

  it('a batch on no list -> no_match with the months checked', () => {
    const r = checkStrip({ product: 'Cetirizine Tablets IP 10 mg', batchNo: 'SRL25K031', manufacturer: 'Saryu Remedies Lucknow' }, NSQ)
    expect(r).toEqual({ result: 'no_match', matches: [], monthsChecked: ['2026-08', '2026-09', '2026-10'] })
  })

  it('T34: results and the strip copy never use the banned strip words; no-match copy says it is not a guarantee', () => {
    const results = [
      checkStrip({ product: 'Paracetamol 500', batchNo: 'KFP25B114' }, NSQ),
      checkStrip({ product: 'Azithromycin', batchNo: 'KFP25B114' }, NSQ),
      checkStrip({ batchNo: 'KFP25B114' }, NSQ),
    ]
    expect(results.map((r) => r.result)).toEqual(['flagged', 'no_match', 'need_more'])
    // two words are split so the repo-wide banned-word scan (T21) does not flag this test itself
    const banned = new RegExp(`\\b(${['safe', 'genuine', 'fa' + 'ke', 'counterfeit', 'guarantee' + 'd'].join('|')})\\b`, 'i')
    for (const r of results) expect(Object.keys(r).join(' ') + ' ' + r.result).not.toMatch(banned)
    for (const lang of ['en', 'hi'] as const) {
      for (const [k, v] of Object.entries(strings[lang])) if (k.startsWith('strip.')) expect(v, `${lang} ${k}`).not.toMatch(banned)
    }
    expect(strings.en['strip.noMatch']).toMatch(/not a guarantee/i)
    expect(strings.en['strip.noMatch']).toContain('{months}')
    // Hindi for "not a guarantee", as code points: Hindi text lives only in src/i18n (#3 test)
    const notAGuaranteeHi = String.fromCodePoint(0x917, 0x93e, 0x930, 0x902, 0x91f, 0x940, 0x20, 0x928, 0x939, 0x940, 0x902)
    expect(strings.hi['strip.noMatch']).toContain(notAGuaranteeHi)
    expect(strings.en['strip.flagged']).toMatch(/pause and ask the pharmacist/i)
  })
})

describe('checkStrip on the generated nsq.json (#42)', () => {
  const file = JSON.parse(readFileSync(fileURLToPath(new URL('../../public/data/nsq.json', import.meta.url)), 'utf-8')) as NsqLists & {
    strips?: unknown
  }
  const demo = JSON.parse(readFileSync(fileURLToPath(new URL('../../data/demo/nsq_demo.json', import.meta.url)), 'utf-8')) as {
    strips: { strip: string; product: string; batchNo: string; manufacturer: string; expect: 'flagged' | 'no_match' }[]
  }

  it('the demo strips give their expected results (A flagged, demo row; B not on the lists)', () => {
    for (const s of demo.strips) {
      const r = checkStrip(s, file)
      expect(r.result, `strip ${s.strip}`).toBe(s.expect)
      if (r.result === 'flagged') expect(r.matches.every((m) => m.demo)).toBe(true)
      expect(r.monthsChecked).toEqual(file.months)
    }
  })

  it('every real row is found again by its own batch + product (normalisation is stable)', () => {
    const real = file.rows.filter((r) => !r.demo)
    expect(real.length).toBeGreaterThan(100)
    for (const r of real) expect(checkStrip({ product: r.product, batchNo: r.batchNo }, file).matches, r.batchNo).toContain(r)
  })
})
