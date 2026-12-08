import { Icon } from './icons'
import { useT } from './lang'

/** Always-on disclosure that stock and reports are simulated (CLAUDE.md §2). */
export function DemoRibbon({ className = '' }: { className?: string }) {
  const tr = useT()
  return (
    <p
      className={`flex items-center justify-center gap-2 bg-amber-tint px-3 py-2 text-center text-sm
        font-semibold text-navy ${className}`}
    >
      <Icon name="info" className="shrink-0 text-base" />
      <span>{tr('demo.ribbon')}</span>
    </p>
  )
}
