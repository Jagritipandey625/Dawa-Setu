import { badgeKind, parseEvidenceLine } from '../core/stockScore'
import type { Confidence, StockOutlook, VerificationSource } from '../core/types'
import type { StringKey } from '../i18n/strings'
import type { IconName } from './icons'

export type BadgeTone = 'teal' | 'amber' | 'grey' | 'red'

export interface StockBadgeSpec {
  key: StringKey
  icon: IconName
  tone: BadgeTone
}

/**
 * Freshness -> word + icon + colour. Status is never colour alone (PLAN §8), so each state
 * has its own icon and its own sentence. "Available" is only ever used for VERIFIED
 * (CLAUDE.md §2) and always carries the timestamp.
 * v1 takes `Confidence`; #40 replaces it with the confidence engine's outlook.
 */
export function stockBadgeFor(
  confidence: Confidence,
  source?: VerificationSource | null,
): StockBadgeSpec {
  switch (confidence) {
    case 'VERIFIED':
      return {
        key: source === 'counter_tap' ? 'stock.availableCounter' : 'stock.availableSheet',
        icon: 'check',
        tone: 'teal',
      }
    case 'ESTIMATED':
      return { key: 'stock.possiblyAvailable', icon: 'clock', tone: 'amber' }
    default:
      return { key: 'stock.unknown', icon: 'question', tone: 'grey' }
  }
}

/**
 * The confidence engine's outlook -> word + icon + colour (#40). `badgeKind` from src/core decides the kind
 * ("available" only for recently_in + VERIFIED); this only picks how to say it, and which named source said it.
 */
export function stockBadgeForOutlook(outlook: StockOutlook): StockBadgeSpec {
  if (!outlook.newest) return { key: 'stock.unknown', icon: 'question', tone: 'grey' }
  switch (badgeKind(outlook)) {
    case 'available':
      return {
        key: outlook.newest.source === 'counter_tap' ? 'stock.availableCounter' : 'stock.availableSheet',
        icon: 'check',
        tone: 'teal',
      }
    case 'possibly_available':
      return { key: 'stock.possiblyAvailable', icon: 'clock', tone: 'amber' }
    case 'reported_out':
      return { key: 'stock.reportedOut', icon: 'cross', tone: 'red' }
    case 'mixed':
      return { key: 'stock.mixed', icon: 'alert', tone: 'amber' }
    default:
      return { key: 'stock.unknown', icon: 'question', tone: 'grey' }
  }
}

/** One evidence line from the engine -> an i18n key + params. `ago` is filled by the caller. */
export function evidenceText(line: string): { key: StringKey; params: Record<string, string | number>; ts?: string } | null {
  const e = parseEvidenceLine(line)
  if (!e) return null
  switch (e.kind) {
    case 'sheet':
      return { key: 'evidence.sheetUpdated', params: {}, ts: e.ts }
    case 'counter':
      return { key: 'evidence.fromCounter', params: {}, ts: e.ts }
    case 'patients_got':
      return { key: 'evidence.patientsGotToday', params: { n: e.count } }
    case 'patients_not_given':
      return { key: 'evidence.patientsNotGivenToday', params: { n: e.count } }
  }
}

/** Evidence strength 1-5 -> words. Never a number or a percentage on screen. */
export function strengthWord(strength: StockOutlook['strength']): StringKey {
  if (strength == null) return 'how.none'
  if (strength >= 4) return 'how.strong'
  if (strength === 3) return 'how.some'
  return 'how.weak'
}
