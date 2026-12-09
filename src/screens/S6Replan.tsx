import { useMemo } from 'react'
import { formatDistance } from '../core/geo'
import { remainingLines, replan, type Leftover, type Stop } from '../core/planner'
import type { PlanLine } from '../core/types'
import type { StringKey } from '../i18n/strings'
import { useSession } from '../store'
import {
  AppShell,
  BigButton,
  Card,
  DemoRibbon,
  Footer,
  HardStopBanner,
  Icon,
  StockBadge,
  TierHeader,
  UndoToast,
  useLang,
  useT,
} from '../ui'
import { buildPlanContext } from './plan'
import { OutletRow, Price } from './S4Plan'
import { useBundle } from './useBundle'

/**
 * S6 Remaining plan (#21) on the fewest-stops planner (#20, `replan()`): only what the counter did not give,
 * grouped into the fewest trips. The tiers always appear in order, so private is never shown on its own
 * (CLAUDE.md §3): ① the counter did not give it, ② Jan Aushadhi stops (or "none with this composition"),
 * ③ private stops last. A line the patient gets drops out and the stops re-plan. We never promise another
 * hospital will supply it.
 */

const LEFTOVER_TEXT: Record<Leftover['reason'], StringKey> = {
  stock_not_known: 's6.leftoverStockNotKnown',
  over_stop_limit: 's6.leftoverOverLimit',
  no_ja_product: 's6.noJaMatch',
  composition_unknown: 'alt.compositionUnknown',
}

function StopCard({
  stop,
  index,
  planLines,
  now,
  onGot,
}: {
  stop: Stop
  index: number
  planLines: readonly PlanLine[]
  now: Date
  onGot: (rxLineId: string) => void
}) {
  const tr = useT()
  const lang = useLang()
  const d = formatDistance(stop.distanceKm, stop.outlet.locationAccuracyKm)
  return (
    <Card className="flex flex-col gap-3">
      <div>
        <p className="text-sm font-bold text-teal">{tr('s6.stop', { n: index + 1 })}</p>
        <p className="text-lg font-bold">{lang === 'hi' ? (stop.outlet.nameHi ?? stop.outlet.name) : stop.outlet.name}</p>
        {stop.onCampus ? <p className="text-base font-semibold text-teal">{tr('s6.onCampusFirst')}</p> : null}
        <p className="flex flex-wrap items-center gap-3 text-base">
          {d ? (
            <span className="text-grey">
              {tr(d.approximate ? 's6.distanceAbout' : 's6.distanceExact', { value: d.value, unit: d.unit })}
            </span>
          ) : null}
          <a className="inline-flex min-h-12 items-center gap-2 text-navy underline" href={stop.mapsUrl} target="_blank" rel="noreferrer">
            <Icon name="mapPin" /> {tr('s6.openInMaps')}
          </a>
        </p>
      </div>

      <p className="text-base font-semibold">{tr('s6.askHere')}</p>
      <ul className="flex flex-col gap-3">
        {stop.lines.map((sl) => {
          const plan = planLines.find((l) => l.rxLineId === sl.rxLineId)
          return (
            <li key={sl.rxLineId} className="flex flex-col gap-2 border-t border-grey-tint pt-2">
              <p className="text-base font-bold">{sl.product.name}</p>
              {stop.tier === 'jan_aushadhi' ? (
                <>
                  <p className="text-base text-navy">{tr('alt.sameComposition')}</p>
                  {plan?.ja ? <Price ppu={plan.ja.ppu} product={plan.ja.product} /> : null}
                </>
              ) : (
                <p className="text-base text-grey">{tr('price.notAvailable')}</p>
              )}
              <StockBadge
                confidence={sl.ranked.outlook.confidence}
                outlook={sl.ranked.outlook}
                lastUpdatedAt={sl.ranked.outlook.newest?.ts ?? null}
                source={sl.ranked.outlook.newest?.source}
                now={now}
                demo={sl.ranked.stock?.dataSource !== 'live_sheet'}
              />
              <BigButton icon="check" onClick={() => onGot(sl.rxLineId)}>
                {tr('s6.gotHere')}
              </BigButton>
            </li>
          )
        })}
      </ul>
    </Card>
  )
}

export default function S6Replan() {
  const tr = useT()
  const { bundle } = useBundle()
  const planLines = useSession((s) => s.planLines)
  const facility = useSession((s) => s.facility)
  const markGot = useSession((s) => s.markGot)
  const undoLast = useSession((s) => s.undoLast)
  const lastTap = useSession((s) => s.lastTap)
  const setStep = useSession((s) => s.setStep)
  // One clock per render pass, so every badge on the screen agrees.
  const now = useMemo(() => new Date(), [])

  // Only what the counter did not give; a line marked got here drops out and the stops re-plan.
  const missing = useMemo(() => planLines.filter((l) => l.status === 'not_got'), [planLines])
  const plan = useMemo(() => {
    if (!bundle) return null
    return replan(remainingLines(missing), buildPlanContext(bundle, facility, now))
  }, [bundle, facility, missing, now])

  const jaStops = plan?.stops.filter((s) => s.tier === 'jan_aushadhi') ?? []
  const privateStops = plan?.stops.filter((s) => s.tier === 'private') ?? []
  const gotHere = planLines.filter((l) => l.status === 'got_ja' || l.status === 'got_private')
  const tappedLine = lastTap ? planLines.find((l) => l.rxLineId === lastTap.rxLineId) : undefined

  function onGot(stopTier: Stop['tier'], rxLineId: string) {
    markGot(rxLineId, stopTier)
  }

  return (
    <AppShell>
      <DemoRibbon />
      <main className="flex flex-1 flex-col gap-4 p-4">
        <h1 className="text-2xl font-bold">{tr('s6.title')}</h1>

        {missing.length === 0 ? <p className="text-base text-grey">{tr('s6.nothingLeft')}</p> : null}

        {missing.length > 0 ? (
          <>
            {/* ① The free counter already said no. */}
            <section className="flex flex-col gap-2">
              <TierHeader tier="govt_free" />
              <p className="text-base text-grey">{tr('s6.notGivenAtCounter')}</p>
            </section>

            {/* Do-not-substitute lines: the banner, and no alternative of any kind. */}
            {missing
              .filter((l) => l.hardStop)
              .map((l) => (
                <Card key={l.rxLineId} className="flex flex-col gap-2">
                  <p className="text-base font-bold">{l.product.name}</p>
                  <HardStopBanner />
                </Card>
              ))}

            {/* ② Government low-cost. */}
            <section className="flex flex-col gap-3">
              <TierHeader tier="jan_aushadhi" />
              {jaStops.length === 0 ? <p className="text-base text-grey">{tr('s6.noJaMatch')}</p> : null}
              {jaStops.map((stop, i) => (
                <StopCard
                  key={stop.outlet.id}
                  stop={stop}
                  index={i}
                  planLines={planLines}
                  now={now}
                  onGot={(id) => onGot('jan_aushadhi', id)}
                />
              ))}
            </section>

            {/* ③ Private, last resort, never before the tiers above. */}
            {privateStops.length > 0 ? (
              <section className="flex flex-col gap-3">
                <TierHeader tier="private" />
                {privateStops.map((stop, i) => (
                  <StopCard
                    key={stop.outlet.id}
                    stop={stop}
                    index={jaStops.length + i}
                    planLines={planLines}
                    now={now}
                    onGot={(id) => onGot('private', id)}
                  />
                ))}
              </section>
            ) : null}

            {/* Lines the planner could not place on this trip, with the honest reason. */}
            {plan?.leftovers.map((left) => (
              <Card key={left.rxLineId} className="flex flex-col gap-2">
                <p className="text-base font-bold">{left.product.name}</p>
                <p className="text-base text-grey">{tr(LEFTOVER_TEXT[left.reason])}</p>
                {left.nearestKendras.length > 0 ? (
                  <ul className="list-none">
                    {left.nearestKendras.map((k) => (
                      <OutletRow key={k.outlet.id} ranked={k} now={now} />
                    ))}
                  </ul>
                ) : null}
              </Card>
            ))}
          </>
        ) : null}

        {gotHere.length > 0 ? (
          <Card className="flex flex-col gap-1">
            <p className="text-base font-bold">{tr('s6.gotSoFar')}</p>
            {gotHere.map((l) => (
              <p key={l.rxLineId} className="text-base">
                {l.product.name} — {tr(l.status === 'got_ja' ? 's6.gotJa' : 's6.gotPrivate')}
              </p>
            ))}
          </Card>
        ) : null}

        {lastTap && tappedLine && (tappedLine.status === 'got_ja' || tappedLine.status === 'got_private') ? (
          <UndoToast
            message={`${tappedLine.product.name} — ${tr(tappedLine.status === 'got_ja' ? 's6.gotJa' : 's6.gotPrivate')}`}
            onUndo={undoLast}
          />
        ) : null}

        {/* Information only: a verified national channel, no auto-filing, no promises. */}
        <Card className="flex items-start gap-2">
          <Icon name="info" className="mt-1 shrink-0 text-lg text-navy" />
          <p className="text-base">{tr('complaint.card')}</p>
        </Card>

        <div className="mt-auto flex flex-col gap-2">
          <BigButton icon="check" onClick={() => setStep('summary')}>
            {tr('s6.done')}
          </BigButton>
          <BigButton variant="secondary" onClick={() => setStep('slip')}>
            {tr('common.back')}
          </BigButton>
        </div>
      </main>
      <Footer />
    </AppShell>
  )
}
