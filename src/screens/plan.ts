import { buildMedicinePlan, type CascadeContext } from '../core/cascade'
import { mergeStock } from '../core/stockMerge'
import { makeOutlookOf } from '../core/stockScore'
import type { Outlet, PatientSignal, PlanLine, Product, StockRow } from '../core/types'
import type { Bundle } from '../data'
import { counterStock } from '../data/counterTaps'
import { liveStockRows } from '../data/liveStock'
import { liveSignals } from '../data/signalsSync'

/**
 * Builds the medicine plan for the screens from Manoj's core: the government-first cascade
 * (#12) on top of the free lists (#10/#11), with the confidence engine (#39) deciding every
 * stock outlook. No logic lives here — this only assembles the context.
 */

/** Demo counter-mode taps (#33): this device's own + the last fetched from other phones. */
function counterRows(): StockRow[] {
  if (typeof localStorage === 'undefined') return []
  return counterStock(localStorage)
}

/** Outlet-sheet rows from the last good /api/stock answer (#37/#38), cached on this device. */
function liveRows(): StockRow[] {
  if (typeof localStorage === 'undefined') return []
  return liveStockRows(localStorage)
}

function thisDeviceSignals(): PatientSignal[] {
  if (typeof localStorage === 'undefined') return []
  // This phone's taps plus other phones' taps from the last /api/signal fetch (#41), each tap once.
  return liveSignals(localStorage)
}

export function buildPlanContext(
  bundle: Bundle,
  facility: Outlet | null,
  now: Date,
  liveSignals: readonly PatientSignal[] = thisDeviceSignals(),
  counter: readonly StockRow[] = counterRows(),
  live: readonly StockRow[] = liveRows(),
): CascadeContext {
  // live sheet -> counter tap -> demo for the primary row; every row stays evidence (PLAN §6.10)
  const stock = mergeStock({ demo: bundle.stock, live, counter })
  return {
    facility,
    // Distances are measured from the chosen facility; we never ask for finer location.
    location: null,
    byKey: bundle.byKey,
    outlets: bundle.outlets,
    outletById: bundle.outletById,
    freeLists: bundle.freeLists,
    stock,
    outlookOf: makeOutlookOf({
      stock,
      demoSignals: bundle.radarSeed,
      liveSignals,
      now,
    }),
    now,
  }
}

export function buildPlan(
  bundle: Bundle,
  facility: Outlet | null,
  lines: readonly { id: string; chosen: Product }[],
  now: Date,
): PlanLine[] {
  const ctx = buildPlanContext(bundle, facility, now)
  return lines.map((l) => buildMedicinePlan({ rxLineId: l.id, product: l.chosen }, ctx))
}
