import { confidenceOf } from '../core/freshness'
import { haversineKm } from '../core/geo'
import type {
  CompositionKey,
  FacilityLevel,
  Outlet,
  PlanLine,
  Product,
  RankedOutlet,
  StockOutlook,
  StockRow,
} from '../core/types'
import type { Bundle } from '../data'

/**
 * TEMPORARY stand-in for Manoj's buildPlan() (#10 free lists, #11 govtFree, #12 cascade) and the
 * confidence engine (#39). It lets the screens be built and demoed before those land; swap the two
 * calls below for his functions at wiring time and delete this file.
 *
 * It invents no medicine data: products, prices, outlets and stock all come from the bundle. The one
 * stand-in is FREE_LIST_LEVELS, transcribed from the generated `data/demo/demo_cases.json`, because
 * `free_lists.json` is not built yet.
 */

/** key -> facility levels that list it free. From data/demo/demo_cases.json (generated). */
const FREE_LIST_LEVELS: Record<string, FacilityLevel[]> = {
  'metformin_hcl:500:mg|tablet|SR': [],
  'amlodipine_besilate:5:mg|tablet|IR': ['PHC', 'CHC', 'DH', 'MC'],
  'telmisartan:40:mg|tablet|IR': ['PHC', 'CHC', 'DH', 'MC'],
  'atorvastatin_calcium:10:mg|tablet|IR': ['PHC', 'CHC', 'DH', 'MC'],
  'levothyroxine_sodium:50:mcg|tablet|IR': [],
  'pantoprazole_sodium:40:mg|tablet|DR': [],
}

const UNKNOWN_OUTLOOK: StockOutlook = {
  outlook: 'unknown',
  confidence: 'UNKNOWN',
  strength: null,
  newest: null,
  lines: [],
}

/** One stock row -> an outlook. Stands in for stockScore.ts (#39). */
function outlookOf(row: StockRow | null, now: Date): StockOutlook {
  if (!row || !row.lastUpdatedAt) return UNKNOWN_OUTLOOK
  const confidence = confidenceOf(row, now)
  if (confidence === 'UNKNOWN') return UNKNOWN_OUTLOOK
  return {
    outlook: row.status === 'in_stock' ? 'recently_in' : 'recently_out',
    confidence,
    strength: confidence === 'VERIFIED' ? 4 : 2,
    newest: {
      source: row.verificationSource,
      ts: row.lastUpdatedAt,
      dataSource: row.dataSource,
    },
    lines: [],
  }
}

const CONFIDENCE_RANK = { VERIFIED: 0, ESTIMATED: 1, UNKNOWN: 2 } as const

export interface PlanContext {
  bundle: Bundle
  facility: Outlet
  now: Date
}

function stockKeyOf(outletId: string, key: CompositionKey): string {
  return `${outletId}\u0000${key}`
}

function buildStockIndex(stock: readonly StockRow[]): Map<string, StockRow> {
  const index = new Map<string, StockRow>()
  for (const row of stock) {
    const id = stockKeyOf(row.outletId, row.key)
    const seen = index.get(id)
    // Keep the freshest row per outlet + composition.
    if (!seen || (row.lastUpdatedAt ?? '') > (seen.lastUpdatedAt ?? '')) index.set(id, row)
  }
  return index
}

function rank(
  ctx: PlanContext,
  index: Map<string, StockRow>,
  outlets: readonly Outlet[],
  key: CompositionKey,
  limit: number,
): RankedOutlet[] {
  const from = { lat: ctx.facility.lat, lng: ctx.facility.lng }

  return outlets
    .map((outlet): RankedOutlet => {
      const stock = index.get(stockKeyOf(outlet.id, key)) ?? null
      return {
        outlet,
        distanceKm: haversineKm(from, { lat: outlet.lat, lng: outlet.lng }),
        stock,
        outlook: outlookOf(stock, ctx.now),
      }
    })
    .sort((a, b) => {
      // Outlook first, then freshness, then distance — never price, never tier order.
      const inStock = Number(b.outlook.outlook === 'recently_in') - Number(a.outlook.outlook === 'recently_in')
      if (inStock !== 0) return inStock
      const conf = CONFIDENCE_RANK[a.outlook.confidence] - CONFIDENCE_RANK[b.outlook.confidence]
      if (conf !== 0) return conf
      return (a.distanceKm ?? Infinity) - (b.distanceKm ?? Infinity)
    })
    .slice(0, limit)
}

/** Build one plan line for a product the patient confirmed. */
export function buildDemoPlanLine(
  ctx: PlanContext,
  index: Map<string, StockRow>,
  rxLineId: string,
  product: Product,
): PlanLine {
  const { bundle, facility } = ctx
  const key = product.key
  const hardStop = product.dns

  const levels = key ? (FREE_LIST_LEVELS[key] ?? []) : []
  const listed = facility.level ? levels.includes(facility.level) : false

  const counterRow = key ? (index.get(stockKeyOf(facility.id, key)) ?? null) : null
  const counter: RankedOutlet | null = {
    outlet: facility,
    distanceKm: 0,
    stock: counterRow,
    outlook: outlookOf(counterRow, ctx.now),
  }

  const jaProduct = key ? bundle.byKey.get(key)?.find((p) => p.kind === 'ja') ?? null : null
  const saving =
    jaProduct && jaProduct.ppu != null && product.ppu != null
      ? Math.round((product.ppu - jaProduct.ppu) * 100) / 100
      : null

  const jaOutlets = bundle.outlets.filter((o) => o.kind === 'ja')
  const privateOutlets = bundle.outlets.filter((o) => o.kind === 'private')

  return {
    rxLineId,
    product,
    hardStop,
    govt: {
      listed,
      match: listed ? 'exact' : null,
      // Real free-list sources arrive with #10/#11; we show no source rather than claim one.
      sources: [],
      askFor: {
        genericName: product.components.map((c) => c.saltName).join(' + '),
        strength: product.components
          .map((c) => (c.strengthValue != null && c.strengthUnit ? `${c.strengthValue} ${c.strengthUnit}` : null))
          .filter(Boolean)
          .join(' + ') || null,
        form: product.dosageForm,
        release: product.releaseType,
        jaProductName: hardStop ? null : (jaProduct?.name ?? null),
      },
      counter,
    },
    // A do-not-substitute medicine gets no alternatives in any tier (CLAUDE.md §2).
    ja:
      hardStop || !jaProduct || !key
        ? null
        : {
            product: jaProduct,
            ppu: jaProduct.ppu,
            saving: saving != null && saving > 0 ? saving : null,
            outlets: rank(ctx, index, jaOutlets, key, 3),
          },
    private:
      hardStop || !key
        ? null
        : {
            // NPPA ceiling prices are not in the bundle yet -> "Price not available", never a guess.
            ceilingPpu: null,
            ceilingSource: null,
            outlets: rank(ctx, index, privateOutlets, key, 2),
          },
    status: 'pending',
  }
}

export function buildDemoPlan(
  ctx: PlanContext,
  lines: readonly { id: string; chosen: Product }[],
): PlanLine[] {
  const index = buildStockIndex(ctx.bundle.stock)
  return lines.map((l) => buildDemoPlanLine(ctx, index, l.id, l.chosen))
}
