// Data bundle loader (issue #8, docs/PLAN.md §5.5). Owner: Manoj.
// Fetches public/data/*.json once, maps the short fields to the types in src/core/types.ts, builds lookup maps
// and caches the result in memory. The service worker precaches these files, so this also works offline.
// `parseBundle` is pure (injected `now`) so it can be tested without a network.

import type {
  CompositionKey,
  FacilityLevel,
  NsqRecord,
  Outlet,
  PatientSignal,
  Product,
  SourceRef,
  StockRow,
  VerificationSource,
} from '@/core/types'

// ---- file shapes (as written by scripts/data/*.py) -------------------------------------------------------------

type ProductRow = {
  id: string
  n: string
  a?: string[]
  t: 'ja' | 'brand'
  /** Index into ProductsFile.keys, or null when the product has no key. */
  k: number | null
  /** Only on unkeyed rows; keyed rows read components, form and release from the key. */
  c?: [string, number | null, string | null][]
  f?: string | null
  r?: string | null
  mrp: number | null
  ppu: number | null
  ps: string | null
  pd: string | null
  dns?: 1
}

export interface ProductsFile {
  schemaVersion: number
  kind: 'derived'
  salts: Record<string, string>
  keys: string[]
  products: ProductRow[]
}

export interface CompositionsFile {
  schemaVersion: number
  kind: 'derived'
  compositions: Record<string, { ids: string[]; ja: string | null; cheapestPpu: number | null; nlem: 0 | 1 }>
}

export interface SafetyFile {
  schemaVersion: number
  doNotSubstitute: { saltId: string; saltName: string; reason: string }[]
}

export interface OutletsFile {
  schemaVersion: number
  kind: 'derived'
  outlets: Outlet[]
}

/** One free-list entry (#10). Keys are exact composition keys, or `saltId|form|release` for `molecule_form`. */
export interface FreeListEntry {
  level: FacilityLevel
  /** 'NLEM_2022' | 'NHSRC_EDL' (facility-wise EDL, #29) | 'NHSRC_AAM_EML'. */
  source: string
  sourceRef: SourceRef
  /** 'exact' = same key; 'molecule_form' = strength not given in the list (label only, never an alternative). */
  match: 'exact' | 'molecule_form'
  /** 'release_assumed_dr' = PPI oral solid read as delayed-release (same rule as the product list). */
  note?: string
}

export interface FreeListsFile {
  schemaVersion: number
  kind: 'derived'
  lists: Record<string, FreeListEntry[]>
}

export interface StockDemoFile {
  kind: 'demo'
  outlets: string[]
  keys: string[]
  sources: VerificationSource[]
  /** [outletIndex, keyIndex, inStock 1|0, ageHours|null, sourceIndex] */
  rows: [number, number, 0 | 1, number | null, number][]
}

export interface RadarSeedFile {
  kind: 'demo'
  signals: { facilityId: string; key: string; status: 'got' | 'not_given'; ageHours: number; source: 'patient_tap' }[]
}

/** CDSCO NSQ / spurious lists (#42, PLAN §5.7) + the D6 demo rows (`demo: true`, fictional makers). */
export interface NsqFile {
  schemaVersion: number
  kind: 'real'
  /** Months with real CDSCO rows, e.g. ["2026-08", "2026-09", "2026-10"]. Demo rows do not extend this. */
  months: string[]
  source: BundleSource
  rows: NsqRecord[]
}

export interface BundleSource {
  id: string
  name: string
  url: string | null
  date: string | null
}

export interface BundleMeta {
  schemaVersion: number
  version: string
  dataAsOf: string
  files: { name: string; kind: 'real' | 'derived' | 'demo'; bytes: number; gzipBytes: number; sources: BundleSource[] }[]
  counts: Record<string, number>
  nsqMonths: string[]
}

export interface BundleFiles {
  meta: BundleMeta
  products: ProductsFile
  compositions: CompositionsFile
  safety: SafetyFile
  outlets: OutletsFile
  freeLists: FreeListsFile
  stock: StockDemoFile
  radar: RadarSeedFile
  nsq: NsqFile
}

// ---- the loaded bundle -----------------------------------------------------------------------------------------

export interface CompositionInfo {
  /** Product ids with this exact key, cheapest first. */
  ids: string[]
  /** First Jan Aushadhi product with this key, or null. */
  jaId: string | null
  /** Cheapest known price per unit across the key, or null. */
  cheapestPpu: number | null
  /** Some NLEM 2022 entry has this molecule (the level-wise free list is free_lists.json, #10). */
  nlem: boolean
}

export interface Bundle {
  meta: BundleMeta
  /** ISO time the bundle was loaded; demo ages ("N h ago") are anchored here. */
  loadedAt: string
  products: Product[]
  byId: Map<string, Product>
  /** Products per exact key, cheapest first. */
  byKey: Map<CompositionKey, Product[]>
  compositions: Map<CompositionKey, CompositionInfo>
  /** Do-not-substitute salts -> reason. */
  dnsSalts: Map<string, { saltName: string; reason: string }>
  outlets: Outlet[]
  outletById: Map<string, Outlet>
  /** Free-list entries by key (exact composition key or `saltId|form|release`). Read via govtFree.ts (#11). */
  freeLists: Map<string, FreeListEntry[]>
  /** Demo stock (PLAN §5.4 D1-D3), dataSource 'simulated'. Live rows are merged later (#38). */
  stock: StockRow[]
  /** Demo patient taps for the radar (D5), anchored to `loadedAt`. */
  radarSeed: PatientSignal[]
  /** NSQ lists for the strip check (#43): pass straight to `checkStrip(query, bundle.nsq)`. */
  nsq: { months: string[]; rows: NsqRecord[] }
}

const HOUR_MS = 3_600_000

function hoursBefore(now: Date, hours: number): string {
  return new Date(now.getTime() - hours * HOUR_MS).toISOString()
}

type Parts = { comps: [string, number | null, string | null][]; form: string | null; release: string | null }

/**
 * Read components, form and release back out of a key `salt:strength:unit(+...)|form|release`. The builder checks
 * that every key equals the one rebuilt from its product's parts, so this is lossless (components come out sorted
 * by salt id, as in the key).
 */
export function partsFromKey(key: string): Parts {
  const [comps = '', form = null, release = null] = key.split('|')
  return {
    comps: comps.split('+').map((c) => {
      const [saltId = '', strength = '', unit = ''] = c.split(':')
      return [saltId, strength === '' ? null : Number(strength), unit === '' ? null : unit]
    }),
    form,
    release,
  }
}

function toProduct(row: ProductRow, keys: string[], salts: Record<string, string>): Product {
  const key = row.k === null ? null : (keys[row.k] ?? null)
  const parts: Parts = key ? partsFromKey(key) : { comps: row.c ?? [], form: row.f ?? null, release: row.r ?? null }
  return {
    id: row.id,
    name: row.n,
    aliases: row.a ?? [],
    kind: row.t,
    key: key as CompositionKey | null,
    components: parts.comps.map(([saltId, strengthValue, strengthUnit]) => ({
      saltId,
      saltName: salts[saltId] ?? saltId,
      strengthValue,
      strengthUnit,
    })),
    dosageForm: parts.form,
    releaseType: parts.release,
    mrp: row.mrp,
    ppu: row.ppu,
    priceSource: row.ps,
    priceDate: row.pd,
    dns: row.dns === 1,
    dataStatus: 'demo_unverified',
  }
}

/** Pure: turn the raw files into the typed, indexed bundle. `now` anchors the demo ages. */
export function parseBundle(files: BundleFiles, now: Date): Bundle {
  const { salts, keys } = files.products
  const products = files.products.products.map((r) => toProduct(r, keys, salts))
  const byId = new Map(products.map((p) => [p.id, p]))

  const compositions = new Map<CompositionKey, CompositionInfo>()
  const byKey = new Map<CompositionKey, Product[]>()
  for (const [k, v] of Object.entries(files.compositions.compositions)) {
    const key = k as CompositionKey
    compositions.set(key, { ids: v.ids, jaId: v.ja, cheapestPpu: v.cheapestPpu, nlem: v.nlem === 1 })
    byKey.set(key, v.ids.flatMap((id) => byId.get(id) ?? []))
  }
  // Products whose key is missing from compositions.min.json still get an entry (never silently dropped).
  for (const p of products) {
    if (p.key !== null && !compositions.has(p.key)) {
      const list = byKey.get(p.key) ?? []
      list.push(p)
      byKey.set(p.key, list)
    }
  }

  const dnsSalts = new Map(
    files.safety.doNotSubstitute.map((d) => [d.saltId, { saltName: d.saltName, reason: d.reason }]),
  )

  const outlets = files.outlets.outlets
  const outletById = new Map(outlets.map((o) => [o.id, o]))

  const s = files.stock
  const stock: StockRow[] = []
  for (const [oi, ki, inStock, age, si] of s.rows) {
    const outletId = s.outlets[oi]
    const key = s.keys[ki]
    const verificationSource = s.sources[si]
    if (outletId === undefined || key === undefined || verificationSource === undefined) continue
    stock.push({
      outletId,
      key: key as CompositionKey,
      status: inStock === 1 ? 'in_stock' : 'out_of_stock',
      lastUpdatedAt: age === null ? null : hoursBefore(now, age),
      verificationSource,
      dataSource: 'simulated',
    })
  }

  const radarSeed: PatientSignal[] = files.radar.signals.map((g) => ({
    facilityId: g.facilityId,
    key: g.key as CompositionKey,
    status: g.status,
    ts: hoursBefore(now, g.ageHours),
    source: 'patient_tap',
  }))

  return {
    meta: files.meta,
    loadedAt: now.toISOString(),
    products,
    byId,
    byKey,
    compositions,
    dnsSalts,
    outlets,
    outletById,
    freeLists: new Map(Object.entries(files.freeLists.lists)),
    stock,
    radarSeed,
    nsq: { months: files.nsq.months, rows: files.nsq.rows },
  }
}

/** File names in public/data/ for each part of the bundle. */
export const BUNDLE_FILES = {
  meta: 'meta.json',
  products: 'products.min.json',
  compositions: 'compositions.min.json',
  safety: 'safety.json',
  outlets: 'outlets.json',
  freeLists: 'free_lists.json',
  stock: 'stock.demo.json',
  radar: 'radar.seed.json',
  nsq: 'nsq.json',
} as const satisfies Record<keyof BundleFiles, string>

export type FetchJson = (file: string) => Promise<unknown>

const defaultFetchJson: FetchJson = async (file) => {
  const res = await fetch(`${import.meta.env.BASE_URL}data/${file}`)
  if (!res.ok) throw new Error(`Could not load data/${file} (HTTP ${res.status})`)
  return res.json()
}

let cached: Promise<Bundle> | null = null

/**
 * Load the bundle once per page (later calls return the same promise). A failed load is not cached, so the
 * caller can retry. `now` and `fetchJson` are injectable for tests.
 */
export function loadBundle(opts: { now?: () => Date; fetchJson?: FetchJson } = {}): Promise<Bundle> {
  if (cached) return cached
  const fetchJson = opts.fetchJson ?? defaultFetchJson
  const now = opts.now ?? (() => new Date())
  const names = Object.entries(BUNDLE_FILES) as [keyof BundleFiles, string][]
  cached = Promise.all(names.map(async ([part, file]) => [part, await fetchJson(file)] as const))
    .then((entries) => parseBundle(Object.fromEntries(entries) as unknown as BundleFiles, now()))
    .catch((err: unknown) => {
      cached = null
      throw err
    })
  return cached
}

/** Tests only: forget the cached bundle. */
export function resetBundleCache(): void {
  cached = null
}
