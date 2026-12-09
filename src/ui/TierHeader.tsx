import type { Tier } from '../core/types'
import type { StringKey } from '../i18n/strings'
import { useT } from './lang'

/**
 * ① Government free · ② Government low-cost · ③ Private.
 * The order is a constant (CLAUDE.md §3) — `CASCADE` in src/core decides it, never a sort
 * and never this component.
 */
const TIERS: Record<Tier, { key: StringKey; className: string }> = {
  govt_free: { key: 'tier.govtFree', className: 'bg-teal text-white' },
  jan_aushadhi: { key: 'tier.govtLowCost', className: 'bg-teal-tint text-navy' },
  private: { key: 'tier.private', className: 'bg-grey-tint text-navy' },
}

export function TierHeader({ tier, className = '' }: { tier: Tier; className?: string }) {
  const tr = useT()
  const spec = TIERS[tier]
  return (
    <h2 className={`tier-heading px-3 py-2 text-base font-bold ${spec.className} ${className}`}>
      {tr(spec.key)}
    </h2>
  )
}
