import { describe, expect, it } from 'vitest'
import { fileURLToPath } from 'node:url'
import { readFileSync } from 'node:fs'
import { BUNDLE_FILES, parseBundle } from '../data'
import type { BundleFiles } from '../data/loadBundle'
import { buildNameIndex } from './nameMatcher'
import { linesFromOcr, matchText } from './rxFromOcr'

const files = Object.fromEntries(
  Object.entries(BUNDLE_FILES).map(([key, file]) => [
    key,
    JSON.parse(readFileSync(fileURLToPath(new URL(`../../public/data/${file}`, import.meta.url)), 'utf8')),
  ]),
) as unknown as BundleFiles
const bundle = parseBundle(files, new Date('2026-12-09T06:00:00Z'))
const index = buildNameIndex(bundle.products)

describe('OCR lines -> shortlist (#24)', () => {
  it('turns the live Gemini read of the synthetic slip into the right shortlists', () => {
    // Exactly what /api/ocr returned on 2026-12-09 for our typed demo slip (fictional doctor).
    const { lines, unreadable } = linesFromOcr(
      [
        { text: 'Tab Amlopres 5 mg', strength: '5 mg', form: 'Tab' },
        { text: 'Tab Glycomet 500 SR', strength: '500 SR', form: 'Tab' },
        { text: 'Tab Paracetamol 500 mg', strength: '500 mg', form: null },
      ],
      index,
    )
    expect(unreadable).toBe(0)
    expect(lines.map((l) => l.rawText)).toEqual(['Tab Amlopres 5 mg', 'Tab Glycomet 500 SR', 'Tab Paracetamol 500 mg'])
    expect(lines[0]!.candidates[0]!.key).toBe('amlodipine_besilate:5:mg|tablet|IR')
    expect(lines[1]!.candidates[0]!.key).toBe('metformin_hcl:500:mg|tablet|SR')
    for (const l of lines) expect(l.candidates.length).toBeGreaterThan(0)
    for (const l of lines) expect(l.candidates.length).toBeLessThanOrEqual(3)
  })

  it('puts every demo medicine on the shortlist for the sample prescription photo', () => {
    // Live /api/ocr output for public/demo/sample-prescription.jpg (2026-12-09, three identical runs).
    const read = (text: string, strength: string) => ({ text, strength, form: 'Tab' })
    const { lines } = linesFromOcr(
      [
        read('Tab Glycomet 500 SR', '500 SR'),
        read('Tab Amlopres 5', '5'),
        read('Tab Telma 40', '40'),
        read('Tab Lipvas 10', '10'),
        read('Tab Thyronorm 50 mcg', '50 mcg'),
      ],
      index,
    )
    // data/demo/demo_cases.json brand product ids, in order (S3 DEMO_PRODUCT_IDS).
    const want = ['p_15042', 'p_1721', 'p_32626', 'p_19307', 'p_33839']
    lines.forEach((l, i) => expect(l.candidates.map((c) => c.id)).toContain(want[i]))
  })

  it('counts illegible lines, skips blanks and repeats, keeps unknown names with an empty shortlist', () => {
    const { lines, unreadable } = linesFromOcr(
      [
        { text: '?', strength: null, form: null },
        { text: '  ', strength: null, form: null },
        { text: 'Zzqxwv', strength: null, form: null },
        { text: 'zzqxwv', strength: null, form: null },
      ],
      index,
    )
    expect(unreadable).toBe(2)
    expect(lines).toEqual([{ rawText: 'Zzqxwv', candidates: [] }])
  })

  it('adds a split-out strength only when the line lacks it', () => {
    expect(matchText({ text: 'Telma', strength: '40 mg', form: null })).toBe('Telma 40 mg')
    expect(matchText({ text: 'Telma 40', strength: '40 mg', form: null })).toBe('Telma 40')
    expect(matchText({ text: 'Telma 40', strength: null, form: null })).toBe('Telma 40')
  })
})
