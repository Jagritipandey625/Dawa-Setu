import { useT } from './lang'

/**
 * Marks one row, price or report as demo data. CLAUDE.md §2: never hidden, never subtle —
 * only a real outlet's shared sheet is shown without it.
 */
export function DemoTag({ className = '' }: { className?: string }) {
  const tr = useT()
  return (
    <span
      className={`demo-label inline-flex items-center rounded-md border border-amber bg-amber-tint px-1.5 py-0.5
        text-sm font-bold tracking-wide text-navy ${className}`}
    >
      {tr('demo.tag')}
    </span>
  )
}
