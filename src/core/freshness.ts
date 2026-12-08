// Stock freshness (issue #7, docs/PLAN.md §6.4). Owner: Manoj. Pure: `now` is always injected, never read here.
//
// CLAUDE.md §2: freshness is computed at render time from `lastUpdatedAt`, never stored.
//   <=12 h from a named source (counter_tap or outlet_sheet) -> VERIFIED
//   12-72 h, or a patient report up to 72 h old             -> ESTIMATED (a patient report is never VERIFIED)
//   >72 h, no timestamp, or an unreadable timestamp          -> UNKNOWN

import type { Confidence, VerificationSource } from './types'

export const VERIFIED_MAX_HOURS = 12
export const ESTIMATED_MAX_HOURS = 72

const HOUR_MS = 3_600_000

/**
 * Hours between `ts` and `now`; null if `ts` is missing or unreadable. A timestamp slightly in the future (another
 * phone's clock is ahead) counts as 0 h, not negative.
 */
export function hoursSince(ts: string | null | undefined, now: Date): number | null {
  if (!ts) return null
  const t = Date.parse(ts)
  if (Number.isNaN(t)) return null
  return Math.max(0, (now.getTime() - t) / HOUR_MS)
}

/** Confidence of one stock report at `now`. `outlet_sheet` is treated exactly like `counter_tap`. */
export function confidenceOf(
  r: { lastUpdatedAt: string | null; verificationSource: VerificationSource },
  now: Date,
): Confidence {
  const h = hoursSince(r.lastUpdatedAt, now)
  if (h === null || h > ESTIMATED_MAX_HOURS) return 'UNKNOWN'
  if (r.verificationSource === 'patient_report') return 'ESTIMATED'
  return h <= VERIFIED_MAX_HOURS ? 'VERIFIED' : 'ESTIMATED'
}
