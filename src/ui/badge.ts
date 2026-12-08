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
 * The confidence engine's outlook -> word + icon + colour (#40). The engine decides the direction;
 * this only picks how to say it. "Available" needs recently_in AND VERIFIED (CLAUDE.md §2).
 */
export function stockBadgeForOutlook(outlook: StockOutlook): StockBadgeSpec {
  if (!outlook.newest || outlook.outlook === 'unknown') {
    return { key: 'stock.unknown', icon: 'question', tone: 'grey' }
  }
  if (outlook.outlook === 'recently_out') {
    return { key: 'stock.reportedOut', icon: 'cross', tone: 'red' }
  }
  if (outlook.outlook === 'mixed') {
    return { key: 'stock.mixed', icon: 'alert', tone: 'amber' }
  }
  if (outlook.confidence === 'VERIFIED') {
    return {
      key: outlook.newest.source === 'counter_tap' ? 'stock.availableCounter' : 'stock.availableSheet',
      icon: 'check',
      tone: 'teal',
    }
  }
  return { key: 'stock.possiblyAvailable', icon: 'clock', tone: 'amber' }
}
