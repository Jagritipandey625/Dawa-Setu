import type { SourceRef } from '../core/types'
import { DemoTag } from './DemoTag'
import { Icon } from './icons'

/**
 * Every number on screen carries its source and date (CLAUDE.md §2).
 * Tapping opens the public source when the data has a link.
 */
export function SourceChip({ source, className = '' }: { source: SourceRef; className?: string }) {
  const body = (
    <>
      <Icon name="info" className="shrink-0 text-sm" />
      <span className="min-w-0 [overflow-wrap:anywhere]">{source.label}</span>
      {source.date ? <span className="text-grey">· {source.date}</span> : null}
      {source.demo ? <DemoTag /> : null}
    </>
  )

  // max-w-full + flex-wrap: a long source name (a file path, a URL) wraps instead of widening the page at 320 px.
  const shared = `inline-flex max-w-full flex-wrap items-center gap-1.5 rounded-md bg-grey-tint px-2 py-1 text-sm text-navy ${className}`

  if (!source.url) return <span className={shared}>{body}</span>

  return (
    <a className={`${shared} underline`} href={source.url} target="_blank" rel="noreferrer">
      {body}
    </a>
  )
}
