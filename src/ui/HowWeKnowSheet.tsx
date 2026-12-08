import { useEffect } from 'react'
import type { StockOutlook } from '../core/types'
import { evidenceText, strengthWord } from './badge'
import { BigButton } from './BigButton'
import { DemoTag } from './DemoTag'
import { Icon } from './icons'
import { useT } from './lang'
import { agoLabel } from './time'

/**
 * "How do we know?" (#40): every piece of evidence behind one stock badge, with its source and age, the
 * evidence strength in words (never a number or a percentage) and how the badge is decided.
 * A bottom sheet: one tap opens it, one tap on Close or outside closes it. Works offline.
 */
export function HowWeKnowSheet({
  outlook,
  demo,
  now,
  onClose,
}: {
  outlook: StockOutlook
  demo: boolean
  now: Date
  onClose: () => void
}) {
  const tr = useT()

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose])

  const lines = outlook.lines
    .map(evidenceText)
    .filter((l): l is NonNullable<typeof l> => l !== null)
    .map((l) => {
      const ago = l.ts ? agoLabel(l.ts, now) : null
      const agoText = ago ? tr(ago.key, ago.params) : ''
      return tr(l.key, { ...l.params, ago: agoText, time: agoText })
    })

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-navy/40" onClick={onClose}>
      <div
        role="dialog"
        aria-modal="true"
        aria-label={tr('evidence.howWeKnow')}
        className="flex w-full max-w-phone flex-col gap-3 rounded-t-2xl bg-white p-4 pb-6 text-navy"
        onClick={(e) => e.stopPropagation()}
      >
        <h2 className="text-lg font-bold">{tr('evidence.howWeKnow')}</h2>

        {lines.length > 0 ? (
          <ul className="flex flex-col gap-2">
            {lines.map((text) => (
              <li key={text} className="flex items-start gap-2 text-base">
                <Icon name="info" className="mt-1 shrink-0" />
                <span>{text}</span>
              </li>
            ))}
          </ul>
        ) : null}

        <p className="text-base font-semibold">{tr(strengthWord(outlook.strength))}</p>
        <p className="text-base text-grey">{tr('how.rule')}</p>
        {demo ? (
          <p className="flex items-center gap-2 text-base">
            <DemoTag /> {tr('how.demo')}
          </p>
        ) : null}

        <BigButton variant="secondary" onClick={onClose}>
          {tr('common.close')}
        </BigButton>
      </div>
    </div>
  )
}
