import type { Confidence, StockOutlook, VerificationSource } from '../core/types'
import { DemoTag } from './DemoTag'
import { Icon } from './icons'
import { useT } from './lang'
import { stockBadgeFor, stockBadgeForOutlook, type BadgeTone } from './badge'
import { agoLabel } from './time'

const TONES: Record<BadgeTone, string> = {
  teal: 'border-teal bg-teal-tint text-navy',
  amber: 'border-amber bg-amber-tint text-navy',
  grey: 'border-grey bg-grey-tint text-navy',
  red: 'border-red bg-red-tint text-navy',
}

/**
 * Freshness is computed at render from `lastUpdatedAt` and never stored (CLAUDE.md §2).
 * `now` is injected rather than read from the clock here, so the badge is deterministic
 * and testable — the same rule src/core follows.
 */
export function StockBadge({
  confidence,
  lastUpdatedAt,
  now,
  source,
  outlook,
  demo = false,
  className = '',
}: {
  confidence: Confidence
  lastUpdatedAt: string | null
  now: Date
  source?: VerificationSource | null
  /** From the confidence engine (#39). When given it decides the word, not `confidence`. */
  outlook?: StockOutlook | null
  demo?: boolean
  className?: string
}) {
  const tr = useT()
  const ago = agoLabel(lastUpdatedAt, now)
  // No timestamp -> no claim, whatever the caller passed in (CLAUDE.md §2).
  const spec = !ago
    ? stockBadgeFor('UNKNOWN')
    : outlook
      ? stockBadgeForOutlook(outlook)
      : stockBadgeFor(confidence, source)
  const word = tr(spec.key, ago ? { ago: tr(ago.key, ago.params) } : undefined)

  return (
    <span
      className={`inline-flex items-center gap-2 rounded-lg border px-2.5 py-1.5 text-base font-semibold
        ${TONES[spec.tone]} ${className}`}
    >
      <Icon name={spec.icon} className="shrink-0 text-base" />
      <span>{word}</span>
      {demo ? <DemoTag /> : null}
    </span>
  )
}
