import type { Comp } from '../core/types'

/**
 * "Metformin 500 mg · tablet · SR" — the exact composition, which is what the patient
 * shows the pharmacist. Built from data, never translated: salt names stay as printed.
 * Release type is always shown, because plain is IR and SR != IR (CLAUDE.md §2).
 */
export function compositionText(
  components: Comp[],
  dosageForm: string | null,
  releaseType: string | null,
): string {
  const salts = components
    .map((c) =>
      c.strengthValue != null && c.strengthUnit
        ? `${c.saltName} ${c.strengthValue} ${c.strengthUnit}`
        : c.saltName,
    )
    .join(' + ')

  return [salts, dosageForm, releaseType].filter(Boolean).join(' · ')
}
