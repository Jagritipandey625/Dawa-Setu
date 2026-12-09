import { useMemo } from 'react'
import { formatDistance, mapsUrl } from '../core/geo'
import type { PlanLine, Product, RankedOutlet } from '../core/types'
import { useSession } from '../store'
import {
  AppShell,
  BigButton,
  Card,
  CompositionLine,
  DemoRibbon,
  Footer,
  HardStopBanner,
  Icon,
  StockBadge,
  SourceChip,
  TierHeader,
  useLang,
  useT,
} from '../ui'
import { RefreshStock } from './RefreshStock'

/** Distance text, with "about" whenever the outlet's location is only known roughly. */
export function DistanceText({ ranked }: { ranked: RankedOutlet }) {
  const tr = useT()
  const d = formatDistance(ranked.distanceKm, ranked.outlet.locationAccuracyKm)
  if (!d) return null
  const key = d.approximate ? 's6.distanceAbout' : 's6.distanceExact'
  return <span className="text-sm text-grey">{tr(key, { value: d.value, unit: d.unit })}</span>
}

export function OutletRow({ ranked, now }: { ranked: RankedOutlet; now: Date }) {
  const tr = useT()
  const lang = useLang()
  return (
    <li className="flex flex-col gap-1 border-t border-grey-tint py-2">
      <span className="text-base font-semibold">{lang === 'hi' ? (ranked.outlet.nameHi ?? ranked.outlet.name) : ranked.outlet.name}</span>
      <div className="flex flex-wrap items-center gap-2">
        <StockBadge
          confidence={ranked.outlook.confidence}
          outlook={ranked.outlook}
          lastUpdatedAt={ranked.outlook.newest?.ts ?? null}
          source={ranked.outlook.newest?.source}
          now={now}
          demo={ranked.stock?.dataSource !== 'live_sheet'}
        />
        <DistanceText ranked={ranked} />
      </div>
      <a
        className="inline-flex min-h-12 items-center gap-2 text-base text-navy underline"
        href={mapsUrl(ranked.outlet.lat, ranked.outlet.lng)}
        target="_blank"
        rel="noreferrer"
      >
        <Icon name="mapPin" /> {tr('s6.openInMaps')}
      </a>
    </li>
  )
}

/** Price, or the honest empty state. Never 0, never a guess (CLAUDE.md §2). */
export function Price({ ppu, product }: { ppu: number | null; product?: Product }) {
  const tr = useT()
  if (ppu == null) return <span className="text-base text-grey">{tr('price.notAvailable')}</span>
  const demo = product?.priceSource === 'demo'
  return (
    <span className="inline-flex flex-wrap items-center gap-2">
      <span className="text-base font-bold">{tr('price.perUnit', { price: ppu.toFixed(2) })}</span>
      {/* Every number shows its source and date (CLAUDE.md §2). */}
      {product?.priceSource ? (
        <SourceChip
          source={{
            id: product.priceSource,
            label: demo ? tr('demo.price') : product.priceSource === 'pmbi_mrp' ? 'PMBI MRP' : product.priceSource,
            date: product.priceDate,
            demo,
          }}
        />
      ) : null}
    </span>
  )
}

export function PlanCard({ line, now }: { line: PlanLine; now: Date }) {
  const tr = useT()
  const { govt, ja } = line

  return (
    <Card className="flex flex-col gap-3">
      <div>
        <p className="text-base font-bold">{line.product.name}</p>
        <CompositionLine
          components={line.product.components}
          dosageForm={line.product.dosageForm}
          releaseType={line.product.releaseType}
          className="mt-1 text-base font-normal text-grey"
        />
      </div>

      {line.hardStop ? <HardStopBanner /> : null}

      {/* Tier 1 — government free. Always first, even when a shop is nearer or cheaper. */}
      <section className="flex flex-col gap-2">
        <TierHeader tier="govt_free" />
        {govt.listed && govt.match === 'molecule_form' ? (
          // Only the molecule and form are on the list, not this strength: say so, never claim it.
          <p className="text-base font-semibold text-teal">{tr('govt.listedMoleculeForm')}</p>
        ) : govt.listed ? (
          <>
            <p className="text-base font-semibold text-teal">
              {tr('govt.listedFree', { level: govt.counter?.outlet.level ?? '' })}
            </p>
            <p className="text-base text-grey">{tr('s4.askAtCounter')}</p>
            <p className="text-slip font-bold">
              {[govt.askFor.genericName, govt.askFor.strength, govt.askFor.form, govt.askFor.release]
                .filter(Boolean)
                .join(' · ')}
            </p>
          </>
        ) : (
          <p className="text-base text-grey">{tr('govt.notListed')}</p>
        )}
        {govt.counter ? (
          <ul className="list-none">
            <OutletRow ranked={govt.counter} now={now} />
          </ul>
        ) : null}
        {govt.listed && govt.sources.length > 0 ? (
          <p className="flex flex-wrap gap-2">
            {govt.sources.map((src) => (
              <SourceChip key={src.id} source={src} />
            ))}
          </p>
        ) : null}
        <p className="text-sm text-grey">{tr('govt.nationalListNote')}</p>
      </section>

      {/* Tier 2 — government low-cost. Absent entirely for a do-not-substitute medicine. */}
      {ja ? (
        <section className="flex flex-col gap-2">
          <TierHeader tier="jan_aushadhi" />
          <p className="text-base font-semibold">{ja.product.name}</p>
          <p className="text-base text-navy">{tr('alt.sameComposition')}</p>
          <div className="flex flex-wrap items-center gap-2">
            <Price ppu={ja.ppu} product={ja.product} />
          </div>
          {ja.saving != null ? (
            <p className="text-base text-teal">
              {tr('s4.saving', { amount: ja.saving.toFixed(2) })}
              <span className="block text-sm text-grey">{tr('s4.savingSource')}</span>
            </p>
          ) : null}
          <ul className="list-none">
            {ja.outlets.map((o) => (
              <OutletRow key={o.outlet.id} ranked={o} now={now} />
            ))}
          </ul>
        </section>
      ) : null}

      {/* Tier 3 — private, last resort, never shown without the tiers above. */}
      {line.private ? (
        <section className="flex flex-col gap-2">
          <TierHeader tier="private" />
          <p className="text-sm text-grey">{tr('price.notAvailable')}</p>
          <ul className="list-none">
            {line.private.outlets.map((o) => (
              <OutletRow key={o.outlet.id} ranked={o} now={now} />
            ))}
          </ul>
        </section>
      ) : null}
    </Card>
  )
}

export default function S4Plan() {
  const tr = useT()
  const planLines = useSession((s) => s.planLines)
  const setStep = useSession((s) => s.setStep)
  // One clock per render pass, so every badge on the screen agrees.
  const now = useMemo(() => new Date(), [])

  return (
    <AppShell>
      <DemoRibbon />
      <main className="flex flex-1 flex-col gap-4 p-4">
        <h1 className="text-2xl font-bold">{tr('s4.title')}</h1>

        <ul className="flex flex-col gap-4">
          {planLines.map((line) => (
            <li key={line.rxLineId}>
              <PlanCard line={line} now={now} />
            </li>
          ))}
        </ul>

        <RefreshStock />

        <div className="mt-auto flex flex-col gap-2">
          <BigButton icon="counter" onClick={() => setStep('slip')}>
            {tr('s4.goToSlip')}
          </BigButton>
          <BigButton variant="secondary" onClick={() => setStep('confirm')}>
            {tr('common.back')}
          </BigButton>
        </div>
      </main>
      <Footer />
    </AppShell>
  )
}
