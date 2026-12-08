// Re-plan with the fewest stops (issue #20, docs/PLAN.md §6.6). Owner: Manoj. Pure: no React, no fetch; the
// context (outlets, outlook, stock, `now`) is injected, the same `CascadeContext` the cascade uses.
//
// After the free counter said "Not given", the remaining lines are grouped into as few outlets as possible:
//   1. Jan Aushadhi first. Greedy set cover over the facility's on-campus Kendra(s) + the nearest Kendras: pick the
//      Kendra that covers the most remaining lines with outlook `recently_in`, then the most with `mixed`; ties go to
//      the on-campus Kendra, then the nearer one. Repeat.
//   2. Private only for the lines Jan Aushadhi cannot cover: no same-key JA product, or no candidate Kendra with a
//      `recently_in` / `mixed` outlook for it. A private shop is never chosen for a line that a Kendra could cover,
//      even when the shop is nearer or covers more lines (CLAUDE.md §3: the cascade order is a constant).
//   3. At most `maxStops` stops in all (default 3). Lines left over get "Stock not known — ask at a nearby Kendra"
//      with the nearest Kendras (only when a same-key JA product exists: a Kendra sells only JA products).
// Other government facilities are never planned as stops: we never promise another hospital will supply it.
// Do-not-substitute lines are a hard stop: no stop, no alternative, returned separately.

import type { CascadeContext } from './cascade'
import { indexStock } from './cascade'
import { haversineKm, mapsUrl } from './geo'
import type { CompositionKey, Outlet, Outlook, PlanLine, Product, RankedOutlet, StockRow } from './types'

export const MAX_STOPS = 3
/** How many nearest Kendras / private shops are candidates for a stop (plus the on-campus Kendra). */
export const PLANNER_CANDIDATES = 15
/** How many nearest Kendras a leftover line lists. */
export const LEFTOVER_KENDRAS = 3

/** One line to collect at a stop: what to ask for there and that outlet's stock outlook for it. */
export interface StopLine {
  rxLineId: string
  /** What to ask for at this stop: the same-key JA product at a Kendra; the prescribed medicine at a private shop. */
  product: Product
  /** The outlet with its stock outlook for this line's key (render with the usual StockBadge / OutletRow). */
  ranked: RankedOutlet
}

export interface Stop {
  /** Never 'govt_free': the free counter already said "Not given". */
  tier: 'jan_aushadhi' | 'private'
  outlet: Outlet
  distanceKm: number | null
  mapsUrl: string
  /** The facility's own on-campus Kendra. */
  onCampus: boolean
  lines: StopLine[]
}

export type LeftoverReason =
  /** A same-key JA product exists but no candidate outlet has recent "in" / mixed evidence. */
  | 'stock_not_known'
  /** A Kendra has recent evidence for it, but the stop limit was reached. */
  | 'over_stop_limit'
  /** No same-key JA product and no private shop with recent evidence. */
  | 'no_ja_product'
  /** Composition not known (no key): no alternative can be shown. */
  | 'composition_unknown'

export interface Leftover {
  rxLineId: string
  product: Product
  reason: LeftoverReason
  /** The nearest Kendras ranked by outlook then distance; empty when there is no same-key JA product. */
  nearestKendras: RankedOutlet[]
}

export interface Replan {
  /** Ordered stops: Jan Aushadhi stops first (most lines first), then private. */
  stops: Stop[]
  leftovers: Leftover[]
  /** Do-not-substitute lines: no stop, no alternative (the red banner shows). */
  hardStops: string[]
}

export interface ReplanOptions {
  maxStops?: number
  candidates?: number
}

/** The lines still to get: "Not given" at the counter, or not answered yet. */
export function remainingLines(planLines: readonly PlanLine[]): PlanLine[] {
  return planLines.filter((l) => l.status === 'not_got' || l.status === 'pending')
}

interface Candidate {
  outlet: Outlet
  distanceKm: number | null
  onCampus: boolean
}

interface Coverable {
  line: PlanLine
  key: CompositionKey
  product: Product
}

const GOOD: ReadonlySet<Outlook> = new Set(['recently_in', 'mixed'])
const OUTLOOK_RANK: Record<Outlook, number> = { recently_in: 0, mixed: 1, unknown: 2, recently_out: 3 }

function nearest(kind: Outlet['kind'], ctx: CascadeContext, n: number, skip: Set<string>): Candidate[] {
  const from = ctx.location ?? ctx.facility
  return ctx.outlets
    .filter((o) => o.kind === kind && !skip.has(o.id))
    .map((outlet) => ({ outlet, distanceKm: from ? haversineKm(from, outlet) : null, onCampus: false }))
    .sort((a, b) => (a.distanceKm ?? Infinity) - (b.distanceKm ?? Infinity) || a.outlet.id.localeCompare(b.outlet.id))
    .slice(0, n)
}

function ranked(c: Candidate, key: CompositionKey, ctx: CascadeContext, stockIdx: Map<string, StockRow[]>): RankedOutlet {
  return {
    outlet: c.outlet,
    distanceKm: c.distanceKm,
    stock: stockIdx.get(`${c.outlet.id}|${key}`)?.[0] ?? null,
    outlook: ctx.outlookOf(c.outlet.id, key),
  }
}

/**
 * Greedy set cover over `cands` for `lines`, up to `budget` stops. Score per outlet: lines covered with
 * `recently_in`, then with `mixed`; ties -> on campus, then nearer, then id. Mutates `left` (covered lines removed).
 */
function cover(
  tier: Stop['tier'],
  cands: Candidate[],
  left: Map<string, Coverable>,
  budget: number,
  ctx: CascadeContext,
  stockIdx: Map<string, StockRow[]>,
): Stop[] {
  // Outlook matrix, computed once: outlet x line.
  const rows = cands.map((c) => ({
    c,
    used: false,
    outlook: new Map([...left.values()].map((v) => [v.line.rxLineId, ctx.outlookOf(c.outlet.id, v.key).outlook])),
  }))
  const dist = (c: Candidate) => c.distanceKm ?? Infinity
  const stops: Stop[] = []
  while (stops.length < budget && left.size > 0) {
    let best: (typeof rows)[number] | null = null
    let bestIn = 0
    let bestMixed = 0
    for (const row of rows) {
      if (row.used) continue
      let nIn = 0
      let nMixed = 0
      for (const id of left.keys()) {
        const o = row.outlook.get(id)
        if (o === 'recently_in') nIn++
        else if (o === 'mixed') nMixed++
      }
      if (nIn + nMixed === 0) continue
      const c = row.c
      const b = best?.c
      const better =
        !b ||
        nIn > bestIn ||
        (nIn === bestIn && nMixed > bestMixed) ||
        (nIn === bestIn &&
          nMixed === bestMixed &&
          ((c.onCampus && !b.onCampus) ||
            (c.onCampus === b.onCampus && (dist(c) < dist(b) || (dist(c) === dist(b) && c.outlet.id < b.outlet.id)))))
      if (better) {
        best = row
        bestIn = nIn
        bestMixed = nMixed
      }
    }
    if (!best) break
    best.used = true
    const c = best.c
    const lines: StopLine[] = []
    for (const [id, v] of left) {
      const o = best.outlook.get(id)
      if (o && GOOD.has(o)) {
        lines.push({ rxLineId: id, product: v.product, ranked: ranked(c, v.key, ctx, stockIdx) })
        left.delete(id)
      }
    }
    stops.push({ tier, outlet: c.outlet, distanceKm: c.distanceKm, mapsUrl: mapsUrl(c.outlet.lat, c.outlet.lng), onCampus: c.onCampus, lines })
  }
  return stops
}

/**
 * Re-plan the remaining lines (pass `remainingLines(planLines)`) into the fewest stops. See the rules at the top
 * of this file. Deterministic for the same inputs.
 */
export function replan(lines: readonly PlanLine[], ctx: CascadeContext, opts: ReplanOptions = {}): Replan {
  const maxStops = opts.maxStops ?? MAX_STOPS
  const n = opts.candidates ?? PLANNER_CANDIDATES
  const stockIdx = indexStock(ctx.stock)

  const hardStops = lines.filter((l) => l.hardStop || l.product.dns).map((l) => l.rxLineId)
  const open = lines.filter((l) => !l.hardStop && !l.product.dns)

  // Jan Aushadhi candidates: the facility's on-campus Kendra(s) first, then the nearest Kendras.
  const campus: Candidate[] = (ctx.facility?.lowCostOnCampus ?? [])
    .map((c) => (c.kind === 'ja' && c.outletId ? ctx.outletById.get(c.outletId) : undefined))
    .filter((o): o is Outlet => !!o && o.kind === 'ja')
    .map((outlet) => {
      const from = ctx.location ?? ctx.facility
      return { outlet, distanceKm: from ? haversineKm(from, outlet) : null, onCampus: true }
    })
  const jaCands = [...campus, ...nearest('ja', ctx, n, new Set(campus.map((c) => c.outlet.id)))]

  // 1. Jan Aushadhi: lines with a same-key JA product.
  const jaLeft = new Map<string, Coverable>()
  for (const l of open) if (l.ja && l.product.key) jaLeft.set(l.rxLineId, { line: l, key: l.product.key, product: l.ja.product })
  // A line JA can cover = some candidate Kendra has recently_in / mixed for it. Only the others may go private.
  const jaCoverable = new Set(
    [...jaLeft.values()].filter((v) => jaCands.some((c) => GOOD.has(ctx.outlookOf(c.outlet.id, v.key).outlook))).map((v) => v.line.rxLineId),
  )
  const jaStops = cover('jan_aushadhi', jaCands, jaLeft, maxStops, ctx, stockIdx)

  // 2. Private: only lines Jan Aushadhi cannot cover (never a line a Kendra has evidence for).
  const pvtLeft = new Map<string, Coverable>()
  for (const l of open) {
    if (!l.product.key || jaCoverable.has(l.rxLineId)) continue
    if (l.ja && !jaLeft.has(l.rxLineId)) continue // already covered by a Kendra stop
    pvtLeft.set(l.rxLineId, { line: l, key: l.product.key, product: l.product })
  }
  const pvtStops = cover('private', nearest('private', ctx, n, new Set()), pvtLeft, maxStops - jaStops.length, ctx, stockIdx)

  // 3. Leftovers.
  const covered = new Set([...jaStops, ...pvtStops].flatMap((s) => s.lines.map((x) => x.rxLineId)))
  const leftovers: Leftover[] = open
    .filter((l) => !covered.has(l.rxLineId))
    .map((l) => {
      const key = l.product.key
      const reason: LeftoverReason = !key
        ? 'composition_unknown'
        : !l.ja
          ? 'no_ja_product'
          : jaCoverable.has(l.rxLineId)
            ? 'over_stop_limit'
            : 'stock_not_known'
      const nearestKendras =
        key && l.ja
          ? jaCands
              .map((c) => ranked(c, key, ctx, stockIdx))
              .sort(
                (a, b) =>
                  OUTLOOK_RANK[a.outlook.outlook] - OUTLOOK_RANK[b.outlook.outlook] ||
                  (a.distanceKm ?? Infinity) - (b.distanceKm ?? Infinity) ||
                  a.outlet.id.localeCompare(b.outlet.id),
              )
              .slice(0, LEFTOVER_KENDRAS)
          : []
      return { rxLineId: l.rxLineId, product: l.ja?.product ?? l.product, reason, nearestKendras }
    })

  return { stops: [...jaStops, ...pvtStops], leftovers, hardStops }
}
