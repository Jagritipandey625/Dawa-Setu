// Cascade: one prescription line -> its plan (issue #12, docs/PLAN.md §6.5). Owner: Manoj. Pure: `now` injected.
//
// THE ORDER RULE (CLAUDE.md §3): government free -> government low-cost (on-campus HRF / Jan Aushadhi) -> private,
// always, as the constant `CASCADE`. It is never a sort: a private shop that is nearer or cheaper still comes last,
// and private is never shown without the two tiers above it. Within a tier, outlets are ranked by stock outlook
// (recently in > mixed > unknown > recently out), then confidence (VERIFIED > ESTIMATED > UNKNOWN), then distance.
// Do-not-substitute medicines are a hard stop: no Jan Aushadhi and no private alternatives at all.

import { confidenceOf } from './freshness'
import { haversineKm, type LatLng } from './geo'
import { counterSlip, listedFree, type FreeLists } from './govtFree'
import {
  CASCADE,
  type CompositionKey,
  type Confidence,
  type Outlet,
  type Outlook,
  type PlanLine,
  type Product,
  type RankedOutlet,
  type StockOutlook,
  type StockRow,
  type Tier,
} from './types'

/** Stock outlook for one (outlet, key). The confidence engine (#39, stockScore.ts) provides the real one. */
export type OutlookOf = (outletId: string, key: CompositionKey | null) => StockOutlook

export interface CascadeContext {
  /** The government facility the patient chose (S1); null if none chosen. */
  facility: Outlet | null
  /** Patient location; null if denied -> distances are measured from the facility. */
  location: LatLng | null
  /** Products per exact key, cheapest first (Bundle.byKey). */
  byKey: ReadonlyMap<CompositionKey, readonly Product[]>
  /** All outlets (Bundle.outlets). */
  outlets: readonly Outlet[]
  outletById: ReadonlyMap<string, Outlet>
  /** Free lists by key (Bundle.freeLists). */
  freeLists: FreeLists
  /** Merged stock rows (demo + live, #38); used for the primary evidence row of each outlet. */
  stock: readonly StockRow[]
  /** Outlook per (outlet, key). Until #39 lands, use `basicOutlook(stock, now)`. */
  outlookOf: OutlookOf
  now: Date
}

/** How many nearest Kendras / private shops are considered, and how many are returned per tier. */
export const CANDIDATES_PER_TIER = 10
export const OUTLETS_PER_TIER = 5

const OUTLOOK_RANK: Record<Outlook, number> = { recently_in: 0, mixed: 1, unknown: 2, recently_out: 3 }
const CONFIDENCE_RANK: Record<Confidence, number> = { VERIFIED: 0, ESTIMATED: 1, UNKNOWN: 2 }

/** Index of stock rows by `outletId|key`, newest first. Build once per plan, not per outlet. */
export function indexStock(stock: readonly StockRow[]): Map<string, StockRow[]> {
  const m = new Map<string, StockRow[]>()
  for (const r of stock) {
    const id = `${r.outletId}|${r.key}`
    const list = m.get(id)
    if (list) list.push(r)
    else m.set(id, [r])
  }
  const t = (r: StockRow) => (r.lastUpdatedAt ? Date.parse(r.lastUpdatedAt) : -Infinity)
  for (const list of m.values()) list.sort((a, b) => t(b) - t(a))
  return m
}

/**
 * TEMPORARY outlook until the confidence engine (#39) lands: the newest row decides. UNKNOWN freshness -> unknown;
 * otherwise in stock -> recently_in, out -> recently_out. #39 replaces this with weighted evidence + patient taps.
 */
export function basicOutlook(stock: readonly StockRow[], now: Date): OutlookOf {
  const idx = indexStock(stock)
  return (outletId, key) => {
    const newest = key ? idx.get(`${outletId}|${key}`)?.[0] : undefined
    if (!newest) return { outlook: 'unknown', confidence: 'UNKNOWN', strength: null, newest: null, lines: [] }
    const confidence = confidenceOf(newest, now)
    const outlook: Outlook = confidence === 'UNKNOWN' ? 'unknown' : newest.status === 'in_stock' ? 'recently_in' : 'recently_out'
    return {
      outlook,
      confidence,
      strength: confidence === 'UNKNOWN' ? null : 1,
      newest: newest.lastUpdatedAt
        ? { source: newest.verificationSource, ts: newest.lastUpdatedAt, dataSource: newest.dataSource }
        : null,
      lines: [],
    }
  }
}

function rank(outlets: readonly Outlet[], key: CompositionKey | null, ctx: CascadeContext, stockIdx: Map<string, StockRow[]>): RankedOutlet[] {
  const from = ctx.location ?? ctx.facility
  return outlets.map((outlet) => ({
    outlet,
    distanceKm: from ? haversineKm(from, outlet) : null,
    stock: key ? (stockIdx.get(`${outlet.id}|${key}`)?.[0] ?? null) : null,
    outlook: ctx.outlookOf(outlet.id, key),
  }))
}

function byEvidenceThenDistance(a: RankedOutlet, b: RankedOutlet): number {
  return (
    OUTLOOK_RANK[a.outlook.outlook] - OUTLOOK_RANK[b.outlook.outlook] ||
    CONFIDENCE_RANK[a.outlook.confidence] - CONFIDENCE_RANK[b.outlook.confidence] ||
    (a.distanceKm ?? Infinity) - (b.distanceKm ?? Infinity) ||
    a.outlet.id.localeCompare(b.outlet.id)
  )
}

/** The nearest `CANDIDATES_PER_TIER` outlets of a kind, then ranked by evidence and distance. */
function nearestRanked(kind: Outlet['kind'], key: CompositionKey | null, ctx: CascadeContext, stockIdx: Map<string, StockRow[]>, exclude: Set<string>): RankedOutlet[] {
  const ranked = rank(ctx.outlets.filter((o) => o.kind === kind && !exclude.has(o.id)), key, ctx, stockIdx)
  return ranked
    .sort((a, b) => (a.distanceKm ?? Infinity) - (b.distanceKm ?? Infinity) || a.outlet.id.localeCompare(b.outlet.id))
    .slice(0, CANDIDATES_PER_TIER)
    .sort(byEvidenceThenDistance)
    .slice(0, OUTLETS_PER_TIER)
}

/**
 * Build the plan for one confirmed prescription line. The tiers are always government free -> Jan Aushadhi ->
 * private (`CASCADE`); see the order rule at the top of this file.
 * - govt: listed at the facility's level (exact key, or molecule + form), the counter slip, and the facility's own
 *   counter with its stock outlook.
 * - ja: the same-key Jan Aushadhi product (cheapest), its price, the per-unit saving (only when both prices exist and
 *   the JA price is lower), and outlets: the facility's on-campus Kendra(s) first, then the nearest Kendras.
 * - private: last resort; Legal maximum price when known (null until NPPA data is bundled), nearest shops.
 * - Hard stop (do-not-substitute): `ja` and `private` are null.
 * - No key (composition unknown, Tier 0): nothing is listed and there is no Jan Aushadhi alternative; private shops
 *   are still listed for the prescribed medicine itself.
 */
export function buildMedicinePlan(line: { rxLineId: string; product: Product }, ctx: CascadeContext): PlanLine {
  const { product } = line
  const key = product.key
  const stockIdx = indexStock(ctx.stock)
  const level = ctx.facility?.level ?? null
  const listing = level ? listedFree(key, level, ctx.freeLists) : { listed: false, match: null, sources: [] }

  const govt: PlanLine['govt'] = {
    listed: listing.listed,
    match: listing.match,
    sources: listing.sources,
    askFor: counterSlip(product, ctx.byKey),
    counter: ctx.facility ? (rank([ctx.facility], key, ctx, stockIdx)[0] ?? null) : null,
  }

  if (product.dns) return { rxLineId: line.rxLineId, product, hardStop: true, govt, ja: null, private: null, status: 'pending' }

  let ja: PlanLine['ja'] = null
  const jaProduct = key ? ((ctx.byKey.get(key) ?? []).find((p) => p.kind === 'ja' && p.key === key) ?? null) : null
  if (jaProduct) {
    const campus = (ctx.facility?.lowCostOnCampus ?? [])
      .map((c) => (c.outletId ? ctx.outletById.get(c.outletId) : undefined))
      .filter((o): o is Outlet => !!o && o.kind === 'ja')
    const campusIds = new Set(campus.map((o) => o.id))
    const saving =
      product.ppu !== null && jaProduct.ppu !== null && product.ppu > jaProduct.ppu
        ? Math.round((product.ppu - jaProduct.ppu) * 100) / 100
        : null
    ja = {
      product: jaProduct,
      ppu: jaProduct.ppu,
      saving,
      outlets: [...rank(campus, key, ctx, stockIdx), ...nearestRanked('ja', key, ctx, stockIdx, campusIds)],
    }
  }

  return {
    rxLineId: line.rxLineId,
    product,
    hardStop: false,
    govt,
    ja,
    private: { ceilingPpu: null, ceilingSource: null, outlets: nearestRanked('private', key, ctx, stockIdx, new Set()) },
    status: 'pending',
  }
}

/** The tiers of a plan in the fixed CASCADE order, for rendering. Tiers that are null are left out. */
export function planTiers(plan: PlanLine): { tier: Tier; data: PlanLine['govt'] | NonNullable<PlanLine['ja']> | NonNullable<PlanLine['private']> }[] {
  const data = { govt_free: plan.govt, jan_aushadhi: plan.ja, private: plan.private } as const
  return CASCADE.flatMap((tier) => (data[tier] ? [{ tier, data: data[tier] }] : []))
}
