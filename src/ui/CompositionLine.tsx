import type { Comp } from '../core/types'
import { compositionText } from './composition'

export function CompositionLine({
  components,
  dosageForm,
  releaseType,
  slip = false,
  className = '',
}: {
  components: Comp[]
  dosageForm: string | null
  releaseType: string | null
  /** Counter-slip sizing: read at arm's length by the pharmacist. */
  slip?: boolean
  className?: string
}) {
  return (
    <p className={`break-words font-semibold text-navy ${slip ? 'text-slip' : 'text-base'} ${className}`}>
      {compositionText(components, dosageForm, releaseType)}
    </p>
  )
}
