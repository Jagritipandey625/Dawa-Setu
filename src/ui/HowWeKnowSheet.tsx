import { useEffect, useRef } from 'react'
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

  const dialogRef = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    const dialog = dialogRef.current
    dialog?.showModal()
    return () => dialog?.close()
  }, [])

  function dismiss() {
    // Native close restores focus to the stock badge while both elements are still mounted.
    dialogRef.current?.close()
    onClose()
  }

  const lines = outlook.lines
    .map(evidenceText)
    .filter((l): l is NonNullable<typeof l> => l !== null)
    .map((l) => {
      const ago = l.ts ? agoLabel(l.ts, now) : null
      const agoText = ago ? tr(ago.key, ago.params) : ''
      return tr(l.key, { ...l.params, ago: agoText, time: agoText })
    })

  return (
    <dialog
      ref={dialogRef}
      className="evidence-dialog"
      aria-label={tr('evidence.howWeKnow')}
      onCancel={(event) => {
        event.preventDefault()
        dismiss()
      }}
      onClick={(event) => { if (event.target === event.currentTarget) dismiss() }}
    >
      <div className="evidence-sheet flex flex-col gap-3 rounded-t-2xl bg-white p-5 text-navy">
        <div className="evidence-heading">
          <Icon name="info" />
          <h2>{tr('evidence.howWeKnow')}</h2>
        </div>
        <p className="evidence-strength">{tr(strengthWord(outlook.strength))}</p>

        {lines.length > 0 ? (
          <ul className="evidence-list">
            {lines.map((text) => (
              <li key={text}>{text}</li>
            ))}
          </ul>
        ) : null}

        <p className="text-base text-grey">{tr('how.rule')}</p>
        {demo ? (
          <p className="flex items-center gap-2 text-base">
            <DemoTag /> {tr('how.demo')}
          </p>
        ) : null}

        <BigButton variant="secondary" onClick={dismiss}>
          {tr('common.close')}
        </BigButton>
      </div>
    </dialog>
  )
}
