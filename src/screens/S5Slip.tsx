import { record } from '../core/signals'
import type { PlanLine } from '../core/types'
import { useSession } from '../store'
import {
  AppShell,
  BigButton,
  Card,
  DemoRibbon,
  Footer,
  HardStopBanner,
  UndoToast,
  useT,
} from '../ui'

/** The counter slip (#18): what to ask for, in big type, with one tap per answer. */
export default function S5Slip() {
  const tr = useT()
  const planLines = useSession((s) => s.planLines)
  const facility = useSession((s) => s.facility)
  const markGot = useSession((s) => s.markGot)
  const markNotGot = useSession((s) => s.markNotGot)
  const undoLast = useSession((s) => s.undoLast)
  const lastTap = useSession((s) => s.lastTap)
  const setStep = useSession((s) => s.setStep)

  /** Every tap is an anonymous signal: facility, composition, status, time. Nothing else. */
  function recordTap(line: PlanLine, status: 'got' | 'not_given') {
    const key = line.product.key
    if (!facility || !key || typeof localStorage === 'undefined') return
    record(localStorage, { facilityId: facility.id, key, status, now: new Date() })
  }

  function onGot(line: PlanLine) {
    markGot(line.rxLineId, 'govt_free')
    recordTap(line, 'got')
  }

  function onNotGiven(line: PlanLine) {
    markNotGot(line.rxLineId)
    recordTap(line, 'not_given')
  }

  const answered = planLines.filter((l) => l.status !== 'pending').length
  const anyMissing = planLines.some((l) => l.status === 'not_got')

  return (
    <AppShell>
      <DemoRibbon />
      <main className="flex flex-1 flex-col gap-4 p-4">
        <h1 className="text-2xl font-bold">{tr('s5.title')}</h1>
        <p className="text-base text-grey">{tr('s5.showThisScreen')}</p>

        <ul className="flex flex-col gap-3">
          {planLines.map((line) => (
            <li key={line.rxLineId}>
              <Card className="flex flex-col gap-2">
                {/* Ask by generic name, strength, form and release — that is what the counter stocks. */}
                <p className="text-slip font-bold">
                  {[
                    line.govt.askFor.genericName,
                    line.govt.askFor.strength,
                    line.govt.askFor.form,
                    line.govt.askFor.release,
                  ]
                    .filter(Boolean)
                    .join(' · ')}
                </p>
                <p className="text-sm text-grey">{line.product.name}</p>
                {line.hardStop ? <HardStopBanner /> : null}

                {line.status === 'pending' ? (
                  <div className="flex gap-2">
                    <BigButton icon="check" onClick={() => onGot(line)}>
                      {tr('action.gotIt')}
                    </BigButton>
                    <BigButton variant="danger" icon="cross" onClick={() => onNotGiven(line)}>
                      {tr('action.notGiven')}
                    </BigButton>
                  </div>
                ) : (
                  <p className="text-base font-semibold">
                    {line.status === 'not_got' ? tr('action.notGiven') : tr('action.gotIt')}
                  </p>
                )}
              </Card>
            </li>
          ))}
        </ul>

        {lastTap ? (
          <UndoToast message={tr('action.undo')} onUndo={undoLast} />
        ) : null}

        <div className="mt-auto flex flex-col gap-2">
          <BigButton
            icon="counter"
            disabled={answered === 0}
            onClick={() => setStep(anyMissing ? 'replan' : 'summary')}
          >
            {tr('s5.allAnswered')}
          </BigButton>
          <BigButton variant="secondary" onClick={() => setStep('plan')}>
            {tr('common.back')}
          </BigButton>
        </div>
      </main>
      <Footer />
    </AppShell>
  )
}
