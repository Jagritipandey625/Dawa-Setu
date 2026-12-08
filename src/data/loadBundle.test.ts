import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { afterEach, describe, expect, it } from 'vitest'
import type { CompositionKey } from '@/core/types'
import { BUNDLE_FILES, loadBundle, parseBundle, partsFromKey, resetBundleCache, type BundleFiles } from './loadBundle'

const NOW = new Date('2026-12-09T07:30:00.000Z') // 13:00 IST
const K_AMLO = 'amlodipine_besilate:5:mg|tablet|IR' as CompositionKey
const K_LEVO = 'levothyroxine_sodium:50:mcg|tablet|IR' as CompositionKey

function fixture(): BundleFiles {
  return {
    meta: { schemaVersion: 1, version: 'test', dataAsOf: '2026-12-08', files: [], counts: {}, nsqMonths: [] },
    products: {
      schemaVersion: 1,
      kind: 'derived',
      salts: { amlodipine_besilate: 'Amlodipine Besilate', levothyroxine_sodium: 'Levothyroxine Sodium', x_salt: 'X Salt' },
      keys: [K_AMLO, K_LEVO],
      products: [
        { id: 'p_0057', n: 'Amlodipine Tablets IP 5mg', t: 'ja', k: 0, mrp: 5.68, ppu: 0.568, ps: 'pmbi_mrp', pd: '2026-12-05' },
        { id: 'p_2000', n: 'Amlopres 5 Tablet', a: ['amlopres 5 tab'], t: 'brand', k: 0, mrp: 97.1, ppu: 3.2367,
          ps: 'kaggle_1mg', pd: null },
        { id: 'p_3000', n: 'Thyronorm 50mcg Tablet', t: 'brand', k: 1, mrp: null, ppu: null, ps: null, pd: null, dns: 1 },
        { id: 'p_4000', n: 'Unknown Strength Syrup', t: 'brand', k: null, c: [['x_salt', null, null]], f: 'syrup', r: 'IR',
          mrp: 40, ppu: 0.4, ps: 'kaggle_1mg', pd: null },
      ],
    },
    compositions: {
      schemaVersion: 1,
      kind: 'derived',
      compositions: { [K_AMLO]: { ids: ['p_0057', 'p_2000'], ja: 'p_0057', cheapestPpu: 0.568, nlem: 1 } },
    },
    safety: { schemaVersion: 1, doNotSubstitute: [{ saltId: 'levothyroxine_sodium', saltName: 'Levothyroxine Sodium', reason: 'NTI' }] },
    outlets: { schemaVersion: 1, kind: 'derived', outlets: [] },
    freeLists: {
      schemaVersion: 1,
      kind: 'derived',
      lists: { [K_AMLO]: [{ level: 'PHC', source: 'NLEM_2022', sourceRef: { id: 'nlem_2022', label: 'NLEM 2022', date: '2022-09' }, match: 'exact' }] },
    },
    stock: {
      kind: 'demo',
      outlets: ['govt_a', 'ja_b'],
      keys: [K_AMLO],
      sources: ['counter_tap', 'outlet_sheet', 'patient_report'],
      rows: [
        [0, 0, 1, 2, 0],
        [1, 0, 0, null, 2],
        [5, 0, 1, 1, 0], // bad outlet index -> skipped
      ],
    },
    radar: { kind: 'demo', signals: [{ facilityId: 'govt_a', key: K_AMLO, status: 'not_given', ageHours: 24, source: 'patient_tap' }] },
    nsq: {
      schemaVersion: 1,
      kind: 'real',
      months: ['2026-10'],
      source: { id: 'cdsco_nsq', name: 'CDSCO', url: null, date: '2026-12-09' },
      rows: [{ product: 'Paracetamol Tablets IP 500 mg', batchNo: 'KFP25B114', manufacturer: 'Kesarbagh Formulations Pvt. Ltd.',
        mfgDate: '02/2026', expDate: '01/2028', reason: 'Dissolution', lab: null, category: 'NSQ', alertMonth: '2026-10',
        sourceUrl: 'demo', demo: true }],
    },
  }
}

describe('parseBundle (#8)', () => {
  it('maps short fields to Product and keeps every row demo_unverified', () => {
    const b = parseBundle(fixture(), NOW)
    const ja = b.byId.get('p_0057')!
    expect(ja).toMatchObject({ name: 'Amlodipine Tablets IP 5mg', kind: 'ja', key: K_AMLO, dosageForm: 'tablet',
      releaseType: 'IR', mrp: 5.68, priceSource: 'pmbi_mrp', priceDate: '2026-12-05', dns: false, aliases: [] })
    expect(ja.components).toEqual([{ saltId: 'amlodipine_besilate', saltName: 'Amlodipine Besilate', strengthValue: 5, strengthUnit: 'mg' }])
    expect(b.byId.get('p_2000')!.aliases).toEqual(['amlopres 5 tab'])
    expect(b.products.every((p) => p.dataStatus === 'demo_unverified')).toBe(true)
  })

  it('reads components, form and release back from the key (multi-component, decimal strength)', () => {
    expect(partsFromKey('hydrochlorothiazide:12.5:mg+telmisartan:40:mg|tablet|IR')).toEqual({
      comps: [['hydrochlorothiazide', 12.5, 'mg'], ['telmisartan', 40, 'mg']], form: 'tablet', release: 'IR' })
    expect(partsFromKey('ciprofloxacin_hcl:0.3:%|drops|IR').comps).toEqual([['ciprofloxacin_hcl', 0.3, '%']])
  })

  it('keeps an unkeyed product with its own parts and key null (never an alternative)', () => {
    const b = parseBundle(fixture(), NOW)
    const p = b.byId.get('p_4000')!
    expect(p).toMatchObject({ key: null, dosageForm: 'syrup', releaseType: 'IR' })
    expect(p.components).toEqual([{ saltId: 'x_salt', saltName: 'X Salt', strengthValue: null, strengthUnit: null }])
    expect([...b.byKey.values()].flat().some((q) => q.id === 'p_4000')).toBe(false)
  })

  it('keeps a missing price null (never 0) and flags do-not-substitute', () => {
    const p = parseBundle(fixture(), NOW).byId.get('p_3000')!
    expect(p.mrp).toBeNull()
    expect(p.ppu).toBeNull()
    expect(p.dns).toBe(true)
  })

  it('indexes products by exact key, cheapest first, and never drops a key missing from compositions', () => {
    const b = parseBundle(fixture(), NOW)
    expect(b.byKey.get(K_AMLO)!.map((p) => p.id)).toEqual(['p_0057', 'p_2000'])
    expect(b.compositions.get(K_AMLO)).toEqual({ ids: ['p_0057', 'p_2000'], jaId: 'p_0057', cheapestPpu: 0.568, nlem: true })
    expect(b.byKey.get(K_LEVO)!.map((p) => p.id)).toEqual(['p_3000'])
    expect(b.dnsSalts.get('levothyroxine_sodium')?.reason).toBe('NTI')
  })

  it('expands demo stock rows, anchoring ages to the injected now', () => {
    const b = parseBundle(fixture(), NOW)
    expect(b.stock).toEqual([
      { outletId: 'govt_a', key: K_AMLO, status: 'in_stock', lastUpdatedAt: '2026-12-09T05:30:00.000Z',
        verificationSource: 'counter_tap', dataSource: 'simulated' },
      { outletId: 'ja_b', key: K_AMLO, status: 'out_of_stock', lastUpdatedAt: null,
        verificationSource: 'patient_report', dataSource: 'simulated' },
    ])
    expect(b.loadedAt).toBe(NOW.toISOString())
  })

  it('turns radar seed ages into timestamps with exactly the five signal fields', () => {
    const [s] = parseBundle(fixture(), NOW).radarSeed
    expect(s).toEqual({ facilityId: 'govt_a', key: K_AMLO, status: 'not_given', ts: '2026-12-08T07:30:00.000Z', source: 'patient_tap' })
    expect(Object.keys(s!).sort()).toEqual(['facilityId', 'key', 'source', 'status', 'ts'])
  })

  it('exposes the NSQ lists for the strip check (#42/#43)', () => {
    const { nsq } = parseBundle(fixture(), NOW)
    expect(nsq.months).toEqual(['2026-10'])
    expect(nsq.rows).toHaveLength(1)
    expect(nsq.rows[0]).toMatchObject({ batchNo: 'KFP25B114', demo: true })
  })
})

describe('loadBundle (#8)', () => {
  afterEach(() => resetBundleCache())

  it('fetches each file once and caches the bundle', async () => {
    const f = fixture()
    const calls: string[] = []
    const byFile = Object.fromEntries(Object.entries(BUNDLE_FILES).map(([part, file]) => [file, f[part as keyof BundleFiles]]))
    const fetchJson = async (file: string) => {
      calls.push(file)
      return byFile[file]
    }
    const a = await loadBundle({ now: () => NOW, fetchJson })
    const b = await loadBundle({ now: () => NOW, fetchJson })
    expect(b).toBe(a)
    expect(calls.sort()).toEqual(Object.values(BUNDLE_FILES).sort())
  })

  it('does not cache a failed load, so the caller can retry', async () => {
    await expect(loadBundle({ fetchJson: async () => { throw new Error('offline') } })).rejects.toThrow('offline')
    const f = fixture()
    const byFile = Object.fromEntries(Object.entries(BUNDLE_FILES).map(([part, file]) => [file, f[part as keyof BundleFiles]]))
    await expect(loadBundle({ now: () => NOW, fetchJson: async (file) => byFile[file] })).resolves.toBeTruthy()
  })
})

describe('the generated bundle in public/data (#8)', () => {
  const read = (file: string): unknown =>
    JSON.parse(readFileSync(fileURLToPath(new URL(`../../public/data/${file}`, import.meta.url)), 'utf-8'))

  it('parses, is consistent, and loads fast', () => {
    const files = Object.fromEntries(Object.entries(BUNDLE_FILES).map(([part, file]) => [part, read(file)])) as unknown as BundleFiles
    const t0 = performance.now()
    const b = parseBundle(files, NOW)
    const ms = performance.now() - t0

    expect(b.products.length).toBe(files.meta.counts.products)
    // the key read back from products.min.json matches each product's own parts (spot-check: Glycomet 500 SR)
    const glycomet = b.products.find((p) => p.name === 'Glycomet 500 SR Tablet')!
    expect(glycomet).toMatchObject({ key: 'metformin_hcl:500:mg|tablet|SR', dosageForm: 'tablet', releaseType: 'SR' })
    expect(glycomet.components).toEqual([{ saltId: 'metformin_hcl', saltName: expect.stringMatching(/metformin/i), strengthValue: 500, strengthUnit: 'mg' }])
    expect(b.products.some((p) => p.mrp === 0 || p.ppu === 0)).toBe(false)
    // every stock row points at a known outlet and a known key; all demo stock is 'simulated'
    expect(b.stock.length).toBeGreaterThan(10_000)
    expect(b.stock.every((r) => b.outletById.has(r.outletId) && b.byKey.has(r.key) && r.dataSource === 'simulated')).toBe(true)
    // every file the app loads is listed in meta.json with a kind
    const listed = new Map(files.meta.files.map((f) => [f.name, f.kind]))
    for (const file of Object.values(BUNDLE_FILES)) if (file !== 'meta.json') expect(listed.has(file), file).toBe(true)
    expect(listed.get('stock.demo.json')).toBe('demo')
    expect(listed.get('radar.seed.json')).toBe('demo')
    // #10 acceptance: amlodipine 5 mg tablet IR is listed free at PHC (NLEM P); metformin 500 SR is not listed
    expect(b.freeLists.get(K_AMLO)!.some((e) => e.level === 'PHC' && e.source === 'NLEM_2022' && e.match === 'exact')).toBe(true)
    expect(b.freeLists.has('metformin_hcl:500:mg|tablet|SR')).toBe(false)
    expect(b.freeLists.has('metformin_hcl:500:mg|tablet|IR')).toBe(true)
    // every exact free-list key is one of our compositions
    for (const k of b.freeLists.keys()) if (k.split('|')[0]!.includes(':')) expect(b.compositions.has(k as CompositionKey), k).toBe(true)
    // DNS products carry the flag
    expect(b.byKey.get(K_LEVO)!.every((p) => p.dns)).toBe(true)
    // #42: real CDSCO months are listed in meta and in nsq.json; demo rows are fictional-maker rows tagged demo
    expect(listed.get('nsq.json')).toBe('real')
    expect(b.nsq.months.length).toBeGreaterThanOrEqual(1)
    expect(files.meta.nsqMonths).toEqual(b.nsq.months)
    const demoRows = b.nsq.rows.filter((r) => r.demo)
    expect(demoRows.map((r) => r.batchNo).sort()).toEqual(['CHL2604A', 'KFP25B114'])
    expect(b.nsq.rows.filter((r) => !r.demo).every((r) => b.nsq.months.includes(r.alertMonth) && r.batchNo && r.product && r.manufacturer)).toBe(true)
    expect(ms).toBeLessThan(1500)
  })
})
