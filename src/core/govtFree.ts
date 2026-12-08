// Government free lookup (issue #11, docs/PLAN.md §6.3). Owner: Manoj. Pure: no React, no fetch, no clock.
//
// Tier ① of the cascade. A key is "listed at level L" only if a national list names that EXACT key at L
// (CLAUDE.md §3: never claim a DH-level medicine is free at a PHC). A list row without a strength gives a
// 'molecule_form' match: it labels the prescribed medicine ("listed in this form — ask about the strength") and is
// never used to suggest an alternative. The UI says "listed as free", never "you will get it free".

import type { AskFor, CompositionKey, FacilityLevel, Product, SourceRef } from './types'

/** The part of a free-list entry this module reads (bundle: `Bundle.freeLists`, built by #10). */
export interface FreeListEntryLike {
  level: FacilityLevel
  match: 'exact' | 'molecule_form'
  sourceRef: SourceRef
}
export type FreeLists = ReadonlyMap<string, readonly FreeListEntryLike[]>

export interface FreeListing {
  /** Listed at this level (exact key, or molecule + form when the list gives no strength). */
  listed: boolean
  /** 'exact' wins over 'molecule_form'; null when not listed. */
  match: 'exact' | 'molecule_form' | null
  /** The lists that name it at this level (deduplicated by source id). */
  sources: SourceRef[]
}

const NOT_LISTED: FreeListing = { listed: false, match: null, sources: [] }

function sourcesAt(entries: readonly FreeListEntryLike[] | undefined, level: FacilityLevel, match: 'exact' | 'molecule_form'): SourceRef[] {
  const seen = new Map<string, SourceRef>()
  for (const e of entries ?? []) if (e.level === level && e.match === match && !seen.has(e.sourceRef.id)) seen.set(e.sourceRef.id, e.sourceRef)
  return [...seen.values()]
}

/** `salt:strength:unit|form|release` (single component) -> `salt|form|release`; null for combinations. */
function moleculeFormKey(key: CompositionKey): string | null {
  const [comps, form, release] = key.split('|')
  if (!comps || !form || !release || comps.includes('+')) return null
  return `${comps.split(':')[0]}|${form}|${release}`
}

/** Is this composition on the free list for this facility level? A null key (unknown composition) is never listed. */
export function listedFree(key: CompositionKey | null, level: FacilityLevel, freeLists: FreeLists): FreeListing {
  if (!key) return NOT_LISTED
  const exact = sourcesAt(freeLists.get(key), level, 'exact')
  if (exact.length) return { listed: true, match: 'exact', sources: exact }
  const mf = moleculeFormKey(key)
  const loose = mf ? sourcesAt(freeLists.get(mf), level, 'molecule_form') : []
  return loose.length ? { listed: true, match: 'molecule_form', sources: loose } : NOT_LISTED
}

function strengthText(p: Product): string | null {
  const parts = p.components.map((c) => (c.strengthValue == null || !c.strengthUnit ? null : `${c.strengthValue} ${c.strengthUnit}`))
  return parts.length && parts.every((x) => x !== null) ? parts.join(' + ') : null
}

/**
 * What to ask for at the free counter (the counter slip). The UI renders it through i18n; no words are built here
 * beyond the medicine's own names and numbers.
 * - Brand or generic with a key: the generic description from its components (salt names + strengths + form +
 *   release) and the same-key Jan Aushadhi product name, if there is one.
 * - Do-not-substitute medicine: the exact prescribed medicine, and no Jan Aushadhi name (no alternative of any kind).
 * - No key (composition unknown): the prescribed name only, no Jan Aushadhi name.
 */
export function counterSlip(product: Product, byKey: ReadonlyMap<CompositionKey, readonly Product[]>): AskFor {
  const own = { strength: strengthText(product), form: product.dosageForm, release: product.releaseType }
  if (product.dns || product.key === null) return { genericName: product.name, ...own, jaProductName: null }
  const ja = (byKey.get(product.key) ?? []).find((p) => p.kind === 'ja' && p.key === product.key) ?? null
  return {
    genericName: product.components.map((c) => c.saltName).join(' + '),
    ...own,
    jaProductName: ja ? ja.name : null,
  }
}
