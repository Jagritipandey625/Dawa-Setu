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
      <Icon name="document" />
      <span className="source-credit-copy">
        <span className="source-credit-title">{source.label}</span>
        {source.date && <> · <span className="source-credit-date">{source.date}</span></>}
        {source.demo && <> <DemoTag /></>}
      </span>
    </>
  )

  const shared = `source-credit ${className}`

  if (!source.url) return <span className={shared}>{body}</span>

  return (
    <a className={shared} href={source.url} target="_blank" rel="noreferrer">
      {body}
    </a>
  )
}
