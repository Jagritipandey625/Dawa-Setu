import { useMemo } from 'react'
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
  TierHeader,
  UndoToast,
  useT,
} from '../ui'
import { OutletRow, Price } from './S4Plan'

/**
 * Only the medicines the counter did not give (#21). The three tiers always appear in order, so
 * private is never shown on its own (CLAUDE.md §3): ① says the counter did not give it, ② says
 * what Jan Aushadhi has — or that it has nothing with this exact composition — and ③ comes last.
 * We never promise another hospital will supply it.
 */
export default function S6Replan() {
  const tr = useT()
  const planLines = useSession((s) => s.planLines)
  const facility = useSession((s) => s.facility)
  const markGot = useSession((s) => s.markGot)
  const undoLast = useSession((s) => s.undoLast)
  const lastTap = useSession((s) => s.lastTap)
  const setStep = useSession((s) => s.setStep)
  // One clock per render pass, so every badge on the screen agrees.
  const now = useMemo(() => new Date(), [])

  // Lines the counter did not give, including ones the patient has since got elsewhere on this screen.
  const missing = planLines.filter(
    (l) => l.status === 'not_got' || l.status === 'got_ja' || l.status === 'got_private',
  )
  const campusKendraId = facility?.lowCostOnCampus?.find((c) => c.kind === 'ja')?.outletId ?? null
  const tappedLine = lastTap ? missing.find((l) => l.rxLineId === lastTap.rxLineId) : undefined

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
            const answered = line.status !== 'not_got'

            return (
              <li key={line.rxLineId}>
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

                  {/* A do-not-substitute medicine: the banner, and no alternative of any kind. */}
                  {line.hardStop ? <HardStopBanner /> : null}

                  <section className="flex flex-col gap-2">
                    <TierHeader tier="govt_free" />
                    <p className="text-base text-grey">{tr('s6.notGivenAtCounter')}</p>
                  </section>

                  {!line.hardStop ? (
                    <section className="flex flex-col gap-2">
                      <TierHeader tier="jan_aushadhi" />
                      {ja ? (
                        <>
                          <p className="text-base font-semibold">{ja.product.name}</p>
                          <p className="text-base text-navy">{tr('alt.sameComposition')}</p>
                          <Price ppu={ja.ppu} product={ja.product} />

                          {onCampus.length > 0 ? (
                            <>
                              <p className="text-base font-semibold text-teal">{tr('s6.onCampusFirst')}</p>
                              <ul className="list-none">
                                {onCampus.map((o) => (
                                  <OutletRow key={o.outlet.id} ranked={o} now={now} />
                                ))}
                              </ul>
                            </>
                          ) : null}

                          {nearby.length > 0 ? (
                            <>
                              <p className="text-base font-semibold">{tr('s6.nearestKendras')}</p>
                              <ul className="list-none">
                                {nearby.map((o) => (
                                  <OutletRow key={o.outlet.id} ranked={o} now={now} />
                                ))}
                              </ul>
                            </>
                          ) : null}
                        </>
                      ) : (
                        <p className="text-base text-grey">{tr('s6.noJaMatch')}</p>
                      )}
                    </section>
                  ) : null}

                  {line.private ? (
                    <section className="flex flex-col gap-2">
                      <TierHeader tier="private" />
                      <p className="text-base text-grey">{tr('price.notAvailable')}</p>
                      <ul className="list-none">
                        {line.private.outlets.map((o) => (
                          <OutletRow key={o.outlet.id} ranked={o} now={now} />
                        ))}
                      </ul>
                    </section>
                  ) : null}

                  {answered ? (
                    <p className="text-base font-semibold">
                      {line.status === 'got_ja' ? tr('s6.gotJa') : tr('s6.gotPrivate')}
                    </p>
                  ) : !line.hardStop ? (
                    <div className="flex flex-col gap-2">
                      {ja ? (
                        <BigButton icon="check" onClick={() => markGot(line.rxLineId, 'jan_aushadhi')}>
                          {tr('s6.gotJa')}
                        </BigButton>
                      ) : null}
                      {line.private ? (
                        <BigButton variant="secondary" onClick={() => markGot(line.rxLineId, 'private')}>
                          {tr('s6.gotPrivate')}
                        </BigButton>
                      ) : null}
                    </div>
                  ) : null}
                </Card>
              </li>
            )
          })}
        </ul>

        {lastTap && tappedLine && tappedLine.status !== 'not_got' ? (
          <UndoToast
            message={tappedLine.status === 'got_ja' ? tr('s6.gotJa') : tr('s6.gotPrivate')}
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
