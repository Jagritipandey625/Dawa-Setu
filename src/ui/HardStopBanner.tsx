import { Icon } from './icons'
import { useT } from './lang'

/**
 * Do-not-substitute medicines (CLAUDE.md §2): a hard stop. When this shows,
 * the screen renders no alternatives at all — not a cheaper one, not a government one.
 */
export function HardStopBanner({ className = '' }: { className?: string }) {
  const tr = useT()
  return (
    <p
      role="alert"
      className={`hard-stop flex items-start gap-2 rounded-xl border-2 border-red bg-red-tint p-3 text-base
        font-semibold text-navy ${className}`}
    >
      <Icon name="alert" className="mt-0.5 shrink-0 text-xl text-red" />
      <span>{tr('safety.hardStop')}</span>
    </p>
  )
}
