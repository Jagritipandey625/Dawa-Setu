// Stock merge (issue #38, docs/PLAN.md §6.10). Owner: Manoj. Pure: no React, no fetch.
//
// Inputs: demo stock from the bundle (dataSource 'simulated'), outlet-sheet rows from /api/stock ('sample_sheet' /
// 'live_sheet') and counter taps ('counter_mode', this device + other phones). Output: ONE StockRow list that is
// both the evidence for the confidence engine (stockScore.ts) and the source of the primary row per (outlet, key).
//
// Rules:
// - Nothing is relabelled: every row keeps its dataSource, so the Demo tag stays right (only 'live_sheet' has none).
// - Within one feed, a newer row for the same (outlet, key, verificationSource) replaces the older one: a sheet or a
//   counter is the outlet's CURRENT state (DECISIONS D9). Patient reports are separate events and all stay.
// - Demo rows are never dropped: they stay evidence (T35); the engine weighs them by age and source.
// - Primary row for (outlet, key) = precedence live sheet -> counter tap -> demo, then newest (`comparePrimary`).
//   The output is sorted that way within each (outlet, key), and `indexStock` (cascade.ts) uses the same order.

import type { StockDataSource, StockRow } from './types'

/** Lower = shown first as the primary row. */
export const PRECEDENCE: Record<StockDataSource, number> = { live_sheet: 0, sample_sheet: 0, counter_mode: 1, simulated: 2 }

const time = (r: StockRow): number => {
  const t = r.lastUpdatedAt ? Date.parse(r.lastUpdatedAt) : NaN
  return Number.isNaN(t) ? -Infinity : t
}

/** Order of rows for ONE (outlet, key): live sheet -> counter -> demo, then newest first. */
export function comparePrimary(a: StockRow, b: StockRow): number {
  return (PRECEDENCE[a.dataSource] ?? 3) - (PRECEDENCE[b.dataSource] ?? 3) || time(b) - time(a)
}

/** Newest row per (outlet, key, verificationSource, dataSource); patient reports all kept. Input order otherwise kept. */
function newestPerFeed(rows: readonly StockRow[]): StockRow[] {
  const best = new Map<string, StockRow>()
  const events: StockRow[] = []
  for (const r of rows) {
    if (r.verificationSource === 'patient_report') {
      events.push(r)
      continue
    }
    const id = `${r.outletId}|${r.key}|${r.verificationSource}|${r.dataSource}`
    const prev = best.get(id)
    if (!prev || time(r) > time(prev)) best.set(id, r)
  }
  return [...best.values(), ...events]
}

/**
 * Merge demo + live sheet + counter rows into one list (PLAN §6.10). For every (outlet, key) with live or counter
 * rows, its rows (demo ones included) are adjacent and in primary order; other demo rows follow unchanged.
 */
export function mergeStock(input: { demo: readonly StockRow[]; live?: readonly StockRow[]; counter?: readonly StockRow[] }): StockRow[] {
  const fresh = [...newestPerFeed(input.live ?? []), ...newestPerFeed(input.counter ?? [])]
  if (!fresh.length) return [...input.demo]
  const groups = new Map<string, StockRow[]>()
  for (const r of fresh) {
    const id = `${r.outletId}|${r.key}`
    const g = groups.get(id)
    if (g) g.push(r)
    else groups.set(id, [r])
  }
  // Demo rows of an (outlet, key) that has live / counter rows join that group; the rest pass straight through
  // (the bundle holds ~58k demo rows, so they are not regrouped).
  const passThrough: StockRow[] = []
  for (const r of input.demo) {
    const g = groups.get(`${r.outletId}|${r.key}`)
    if (g) g.push(r)
    else passThrough.push(r)
  }
  const out: StockRow[] = []
  for (const g of groups.values()) out.push(...g.sort(comparePrimary))
  return [...out, ...passThrough]
}

/** The primary row for one (outlet, key) from its rows, or null. */
export function primaryRow(rows: readonly StockRow[]): StockRow | null {
  return rows.length ? [...rows].sort(comparePrimary)[0]! : null
}
