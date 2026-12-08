import { useMemo } from 'react'
import { useSession } from '../store'
import {
  AppShell,
  BigButton,
  Card,
  CompositionLine,
  DemoRibbon,
  Footer,
  Icon,
  TierHeader,
  useT,
} from '../ui'
import { OutletRow, Price } from './S4Plan'

/**
 * Only the medicines the counter did not give (#21). Government low-cost first — the on-campus
 * Kendra, then the nearest ones — and private last. We never promise another hospital will supply it.
 */
export default function S6Replan() {
  const tr = useT()
  const planLines = useSession((s) => s.planLines)
  const facility = useSession((s) => s.facility)
  const setStep = useSession((s) => s.setStep)
  // One clock per render pass, so every badge on the screen agrees.
  const now = useMemo(() => new Date(), [])

  const missing = planLines.filter((l) => l.status === 'not_got')
  const campusKendraId = facility?.lowCostOnCampus?.find((c) => c.kind === 'ja')?.outletId ?? null

  return (
    <AppShell>
      <DemoRibbon />
      <main className="flex flex-1 flex-col gap-4 p-4">
        <h1 className="text-2xl font-bold">{tr('s6.title')}</h1>

        <ul className="flex flex-col gap-4">
          {missing.map((line) => {
            const ja = line.ja
            const onCampus = ja?.outlets.filter((o) => o.outlet.id === campusKendraId) ?? []
            const nearby = ja?.outlets.filter((o) => o.outlet.id !== campusKendraId) ?? []

            return (
              <li key={line.rxLineId}>
                <Card className="flex flex-col gap-3">
                  <div>
                    <p className="text-base font-bold">{line.product.name}</p>
                    <CompositionLine
                      components={line.product.components}
                      dosageForm={line.product.dosageForm}
                      releaseType={line.product.releaseType}
                      className="mt-1 text-sm font-normal text-grey"
                    />
                  </div>

                  {ja ? (
                    <section className="flex flex-col gap-2">
                      <TierHeader tier="jan_aushadhi" />
                      <p className="text-base font-semibold">{ja.product.name}</p>
                      <p className="text-sm text-navy">{tr('alt.sameComposition')}</p>
                      <Price ppu={ja.ppu} />

                      {onCampus.length > 0 ? (
                        <>
                          <p className="text-sm font-semibold text-teal">{tr('s6.onCampusFirst')}</p>
                          <ul className="list-none">
                            {onCampus.map((o) => (
                              <OutletRow key={o.outlet.id} ranked={o} now={now} />
                            ))}
                          </ul>
                        </>
                      ) : null}

                      {nearby.length > 0 ? (
                        <>
                          <p className="text-sm font-semibold">{tr('s6.nearestKendras')}</p>
                          <ul className="list-none">
                            {nearby.map((o) => (
                              <OutletRow key={o.outlet.id} ranked={o} now={now} />
                            ))}
                          </ul>
                        </>
                      ) : null}
                    </section>
                  ) : null}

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
              </li>
            )
          })}
        </ul>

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
