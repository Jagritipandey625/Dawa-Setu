import { Icon } from './icons'
import { useT } from './lang'

/**
 * Every Got it / Not given / counter tap is reversible (PLAN §8): an undo toast,
 * never a blocking confirm dialog. `message` comes from the caller's i18n lookup.
 */
export function UndoToast({
  message,
  onUndo,
  className = '',
}: {
  message: string
  onUndo: () => void
  className?: string
}) {
  const tr = useT()
  return (
    <div
      role="status"
      className={`toast flex items-center justify-between gap-3 rounded-xl bg-navy px-4 py-3 text-white ${className}`}
    >
      <span className="text-base">{message}</span>
      <button
        type="button"
        onClick={onUndo}
        className="inline-flex min-h-12 shrink-0 items-center gap-2 rounded-lg px-3 text-base font-bold underline"
      >
        <Icon name="refresh" className="text-lg" />
        {tr('action.undo')}
      </button>
    </div>
  )
}
