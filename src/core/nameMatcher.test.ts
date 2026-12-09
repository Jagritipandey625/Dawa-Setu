import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'
import { BUNDLE_FILES, parseBundle, type BundleFiles } from '@/data/loadBundle'
import { buildNameIndex, matchLine, normalize, search, weightedLevenshtein, MATCH_THRESHOLD } from './nameMatcher'

const read = (f: string): unknown => JSON.parse(readFileSync(fileURLToPath(new URL(`../../public/data/${f}`, import.meta.url)), 'utf-8'))
const files = Object.fromEntries(Object.entries(BUNDLE_FILES).map(([part, f]) => [part, read(f)])) as unknown as BundleFiles
const bundle = parseBundle(files, new Date('2026-12-09T07:30:00.000Z'))
const t0 = performance.now()
const index = buildNameIndex(bundle.products)
const buildMs = performance.now() - t0
const names = (text: string) => matchLine(text, index).map((c) => c.product.name)

describe('normalize', () => {
  it('lowercases, fixes OCR digits inside numbers, strips pack words and mg, splits units', () => {
    expect(normalize('Glycomet 5OO SR Tablet')).toBe('glycomet 500 sr')
    expect(normalize('Tab. AMLODIPINE 5mg')).toBe('amlodipine 5')
    expect(normalize("Glycomet 1gm Tablet SR 10's")).toBe('glycomet 1 gm sr')
    expect(normalize('Telmisartan Tablets IP 40 mg')).toBe('telmisartan 40')
    expect(normalize('Thyronorm 12.5mcg')).toBe('thyronorm 12.5 mcg')
    expect(normalize('l0 mg')).toBe('10')
    expect(normalize(normalize('Glycomet-GP 0.5 Tablet SR'))).toBe(normalize('Glycomet-GP 0.5 Tablet SR'))
  })
})

describe('weightedLevenshtein', () => {
  it('OCR look-alikes cost 0.3, other edits 1', () => {
    expect(weightedLevenshtein('500', '5oo')).toBeCloseTo(0.6)
    expect(weightedLevenshtein('amlong', 'arnlong')).toBeCloseTo(0.3)
    expect(weightedLevenshtein('arnlong', 'amlong')).toBeCloseTo(0.3)
    expect(weightedLevenshtein('dolo', 'clolo')).toBeCloseTo(0.3)
    expect(weightedLevenshtein('abc', 'abd')).toBe(1)
    expect(weightedLevenshtein('', 'ab')).toBe(2)
  })
})

describe('matchLine (#9, PLAN §6.2)', () => {
  it('T23: "Glycomet 5OO SR" -> top 3 contains Glycomet 500 SR with score >= 0.45', () => {
    const top = matchLine('Glycomet 5OO SR', index)
    const hit = top.find((c) => c.product.name === 'Glycomet 500 SR Tablet')
    expect(hit).toBeDefined()
    expect(hit!.score).toBeGreaterThanOrEqual(MATCH_THRESHOLD)
    expect(hit!.tier).toBe(1)
    expect(top.length).toBeLessThanOrEqual(3)
  })

  it('an exact name is rank 1', () => {
    for (const n of ['Glycomet 500 SR Tablet', 'Amlopres 5 Tablet', 'Telma 40 Tablet', 'Thyronorm 50mcg Tablet']) expect(names(n)[0], n).toBe(n)
  })

  it('garbage returns []', () => {
    for (const g of ['xqzv', '', '12', '---', 'qqqq zzzz']) expect(matchLine(g, index), g).toEqual([])
  })

  it('"Amlodipine 5" does not return 10 mg first (strength tokens must agree)', () => {
    const top = matchLine('Amlodipine 5', index)
    expect(top.length).toBeGreaterThan(0)
    expect(top[0]!.product.key).toContain('amlodipine_besilate:5:mg')
    expect(top.some((c) => c.product.key?.includes(':10:mg') && c.score >= top[0]!.score)).toBe(false)
  })

  it('reads a prescription line with dosing noise and still keeps SR vs plain apart', () => {
    expect(names('Tab Glycomet 500 SR 1-0-1 x 30 days')[0]).toBe('Glycomet 500 SR Tablet')
    expect(names('Glycomet 500')[0]).not.toContain('SR')
  })

  it('a generic line finds the generic product (release phrases and salt words unified)', () => {
    expect(matchLine('Metformin 500 SR', index)[0]!.product.key).toBe('metformin_hcl:500:mg|tablet|SR')
    expect(matchLine('Telmisartan 40', index)[0]!.product).toMatchObject({ kind: 'ja', key: 'telmisartan:40:mg|tablet|IR' })
    expect(matchLine('Pantoprazole 40 DR', index)[0]!.product.name).toBe('Pantoprazole Gastro Resistant Tablets IP 40 mg')
  })

  it('shows a repeated brand row only once', () => {
    expect(names('Telma 40').filter((n) => n === 'Telma 40 Tablet')).toHaveLength(1)
    expect(search('telma 40', index).filter((p) => p.name === 'Telma 40 Tablet')).toHaveLength(1)
  })

  it('handles rn/m OCR confusion', () => {
    expect(names('Arnlopres 5')).toContain('Amlopres 5 Tablet')
  })
})

describe('search (type-ahead)', () => {
  it('returns prefix matches first, shortest first', () => {
    const r = search('glycomet', index).map((p) => p.name)
    expect(r[0]).toBe('Glycomet Tablet')
    expect(r.every((n) => n.toLowerCase().startsWith('glycomet'))).toBe(true)
    expect(search('amlopres 5', index)[0]?.name).toBe('Amlopres 5 Tablet')
  })

  it('suggests matching medicines from the first letter and clears them for empty input', () => {
    for (const query of ['D', 'Do', 'Dol', 'Dolo']) {
      const matches = search(query, index, 3)
      expect(matches).toHaveLength(3)
      expect(matches.every(product => [product.name, ...product.aliases].some(name =>
        normalize(name).startsWith(query.toLowerCase()),
      ))).toBe(true)
    }
    expect(search(' ', index)).toEqual([])
    expect(search('-', index)).toEqual([])
  })

  it('falls back to fuzzy matches when nothing starts with the text', () => {
    expect(search('arnlopres 5', index).map((p) => p.name)).toContain('Amlopres 5 Tablet')
    expect(search('xqzv', index)).toEqual([])
  })

  it('stays under 50 ms per keystroke over the full product list (strict in npm run test:perf)', () => {
    expect(index.products.length).toBeGreaterThan(37_000)
    const typed = 'glycomet 500 sr'
    // best of 3 per call: measures the matcher's own cost, not other tests running in parallel on the same CPU
    const bestOf3 = (fn: () => unknown) => {
      let best = Infinity
      for (let r = 0; r < 3; r++) {
        const t = performance.now()
        fn()
        best = Math.min(best, performance.now() - t)
      }
      return best
    }
    let worst = 0
    for (let k = 1; k <= typed.length; k++) worst = Math.max(worst, bestOf3(() => search(typed.slice(0, k), index)))
    for (const q of ['amlodipine 5', 'Glycomet 5OO SR', 'paracetamol 500', 'atorvastatin 10']) worst = Math.max(worst, bestOf3(() => matchLine(q, index)))
    console.info(`name index build ${buildMs.toFixed(0)} ms, worst keystroke ${worst.toFixed(1)} ms`)
    // The 50 ms target is checked alone: `npm run test:perf`. In the full parallel suite other workers load the same
    // 4 MB bundle on the same CPU, so there only a loose guard against an algorithmic regression applies.
    expect(worst).toBeLessThan(import.meta.env.MODE === 'perf' ? 50 : 250)
  })
})
