import { buildMedicinePlan, type CascadeContext } from '../core/cascade'
import { readSignals } from '../core/signals'
import { makeOutlookOf } from '../core/stockScore'
import type { Outlet, PatientSignal, PlanLine, Product } from '../core/types'
import type { Bundle } from '../data'

/**
 * Builds the medicine plan for the screens from Manoj's core: the government-first cascade
 * (#12) on top of the free lists (#10/#11), with the confidence engine (#39) deciding every
 * stock outlook. No logic lives here — this only assembles the context.
 */

function thisDeviceSignals(): PatientSignal[] {
  if (typeof localStorage === 'undefined') return []
  return readSignals(localStorage)
}

export function buildPlanContext(
  bundle: Bundle,
  facility: Outlet | null,
  now: Date,
  liveSignals: readonly PatientSignal[] = thisDeviceSignals(),
): CascadeContext {
  return {
    facility,
    // Distances are measured from the chosen facility; we never ask for finer location.
    location: null,
    byKey: bundle.byKey,
    outlets: bundle.outlets,
    outletById: bundle.outletById,
    freeLists: bundle.freeLists,
    stock: bundle.stock,
    outlookOf: makeOutlookOf({
      stock: bundle.stock,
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
