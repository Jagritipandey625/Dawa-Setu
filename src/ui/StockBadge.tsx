import { useState } from 'react'
import type { Confidence, StockOutlook, VerificationSource } from '../core/types'
import type { StringKey } from '../i18n/strings'
import { DemoTag } from './DemoTag'
import { Icon } from './icons'
import { useT } from './lang'
import { evidenceText, stockBadgeFor, stockBadgeForOutlook } from './badge'
import { HowWeKnowSheet } from './HowWeKnowSheet'
import { agoLabel } from './time'
import './evidence.css'

const SHORT_LABEL: Partial<Record<StringKey, StringKey>> = {
  'stock.availableSheet': 'stockLabel.available',
  'stock.availableCounter': 'stockLabel.available',
  'stock.possiblyAvailable': 'stockLabel.possible',
  'stock.reportedOut': 'stockLabel.out',
}

const SOURCE_LINE: Record<VerificationSource, StringKey> = {
  outlet_sheet: 'evidence.sheetUpdated',
  counter_tap: 'evidence.fromCounter',
  patient_report: 'stockLabel.patientReport',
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
  const age = ago ? tr(ago.key, ago.params) : ''
  const newestSource = outlook?.newest?.source ?? source
  const sourceKey = newestSource ? SOURCE_LINE[newestSource] : null
  const provenance = age && sourceKey ? tr(sourceKey, { ago: age, time: age }) : null
  const word = tr((provenance && SHORT_LABEL[spec.key]) || spec.key, { ago: age })
  const [open, setOpen] = useState(false)

  const badge = (
    <span className="stock-status-row">
      <span className={`stock-status stock-status-${spec.tone} ${className}`}>
        <Icon name={spec.icon} />
        {word}
      </span>
      {demo ? <DemoTag /> : null}
    </span>
  )

  if (!outlook) {
    return (
      <span className="stock-summary">
        {badge}
        {provenance && <span className="stock-detail">{provenance}</span>}
      </span>
    )
  }

  // Keep additional evidence, such as patient counts or a report from a different source.
  // A named report that exactly matches the provenance above only needs to be printed once.
  const first = outlook.lines.map(evidenceText).find((line) => line && !(
    provenance && line.key === sourceKey && line.ts === lastUpdatedAt
  ))
  const firstAgo = first?.ts ? agoLabel(first.ts, now) : null
  const firstAgoText = firstAgo ? tr(firstAgo.key, firstAgo.params) : ''
  const evidence = first ? tr(first.key, { ...first.params, ago: firstAgoText, time: firstAgoText }) : null

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        aria-haspopup="dialog"
        className="stock-summary stock-explainer"
      >
        {badge}
        <span className="stock-footnote">
          {provenance && <span className="stock-detail">{provenance}</span>}
          <span className="stock-evidence-link"><Icon name="info" />{tr('evidence.howWeKnow')}</span>
        </span>
        {evidence && <span className="stock-detail">{evidence}</span>}
      </button>
      {open ? <HowWeKnowSheet outlook={outlook} demo={demo} now={now} onClose={() => setOpen(false)} /> : null}
    </>
  )
}
