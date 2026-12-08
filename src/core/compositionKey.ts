// Exact composition key (issue #6, docs/PLAN.md §6.1). Owner: Manoj. Pure: no React, no fetch, no clock.
//
// Names are matched fuzzily; compositions are matched EXACTLY (CLAUDE.md §2). Two products are alternatives only if
// their keys are byte-identical. Any unknown part -> no key -> never an alternative.
//
// Key: `salt_id:strength:unit(+salt_id:strength:unit...)|dosage_form|release_type`, component strings sorted.
// Must match the Python builder (`data/scripts/build_products.py` key_of/num) byte for byte; the test suite
// rebuilds every product key in data/mvp/products.json.gz to prove it.

import type { Comp, CompositionKey } from './types'

/**
 * Strength as written in a key: integers without a decimal point, other values rounded to 4 places with trailing
 * zeros dropped (5.0 -> "5", 0.50 -> "0.5", 2.50 -> "2.5", 0.12345 -> "0.1235"). Same as Python `num()` + `str()`.
 */
export function trimScale(value: number): string {
  if (Number.isInteger(value)) return String(value)
  return String(Number(value.toFixed(4)))
}

type KeyInput = {
  components: readonly Pick<Comp, 'saltId' | 'strengthValue' | 'strengthUnit'>[] | null | undefined
  dosageForm: string | null | undefined
  releaseType: string | null | undefined
}

/**
 * Build the exact composition key, or null if any part is unknown (no components, a missing salt / strength /
 * unit, a non-finite strength, or a missing form / release type). Component order does not matter.
 */
export function buildKey(p: KeyInput): CompositionKey | null {
  if (!p.dosageForm || !p.releaseType || !p.components || p.components.length === 0) return null
  const parts: string[] = []
  for (const c of p.components) {
    if (!c.saltId || c.strengthValue == null || !Number.isFinite(c.strengthValue) || !c.strengthUnit) return null
    parts.push(`${c.saltId}:${trimScale(c.strengthValue)}:${c.strengthUnit}`)
  }
  return `${parts.sort().join('+')}|${p.dosageForm}|${p.releaseType}` as CompositionKey
}

/** True only when both keys exist and are byte-identical. A null key is never the same as anything (T6, T8). */
export function sameComposition(a: CompositionKey | null | undefined, b: CompositionKey | null | undefined): boolean {
  return !!a && !!b && a === b
}
