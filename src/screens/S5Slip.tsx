import { useRef } from 'react'
import './collection.css'
import { SIGNALS_STORAGE_KEY, readSignals, record } from '../core/signals'
import type { PatientSignal, PlanLine } from '../core/types'
import { flushSignals } from '../data/signalsSync'
import { useSession } from '../store'
import {
  AppShell, ScreenHeading,
  BigButton,
  Card,
  HardStopBanner,
  Icon,
  UndoToast,
  useT,
} from '../ui'

/** Take one signal back out of this phone's list (undo). Nothing else is touched. */
function forgetSignal(signal: PatientSignal) {
  if (typeof localStorage === 'undefined') return
  const kept = readSignals(localStorage).filter(
    (s) => !(s.ts === signal.ts && s.key === signal.key && s.facilityId === signal.facilityId),
  )
  localStorage.setItem(SIGNALS_STORAGE_KEY, JSON.stringify(kept))
}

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

  /** The signal each tap recorded, so Undo can take it back off the radar too. */
  const sent = useRef(new Map<string, PatientSignal>())

  /**
   * A tap is an anonymous signal about the government counter: facility, composition, status, time.
   * Only for medicines on this facility's free list — a brand that was never listed free is not a
   * government shortage, so it must not reach the department's radar.
   */
  function recordTap(line: PlanLine, status: 'got' | 'not_given') {
    const key = line.product.key
    if (!line.govt.listed || !facility || !key || typeof localStorage === 'undefined') return
    sent.current.set(line.rxLineId, record(localStorage, { facilityId: facility.id, key, status, now: new Date() }))
  }

  function onGot(line: PlanLine) {
    markGot(line.rxLineId, 'govt_free')
    recordTap(line, 'got')
  }

  function onNotGiven(line: PlanLine) {
    markNotGot(line.rxLineId)
    recordTap(line, 'not_given')
  }

  function onUndo() {
    if (lastTap) {
      const signal = sent.current.get(lastTap.rxLineId)
      if (signal) {
        forgetSignal(signal)
        sent.current.delete(lastTap.rxLineId)
      }
    }
    undoLast()
  }

  const unanswered = planLines.filter((l) => l.status === 'pending').length
  const answered = planLines.length - unanswered
  const anyMissing = planLines.some((l) => l.status === 'not_got')

  return (
    <AppShell>
      <main className="flex flex-1 flex-col gap-4 p-4">
        <ScreenHeading icon="counter" title={tr('s5.title')}>
          <p className="text-base text-grey">{tr('s5.showThisScreen')}</p>
        </ScreenHeading>

        {planLines.length > 0 ? (
          <div className="counter-progress">
            <label htmlFor="counter-replies">{tr('collectionView.counterProgress')}</label>
            <span>{tr('collectionView.ofTotal', { n: answered, total: planLines.length })}</span>
            <progress id="counter-replies" value={answered} max={planLines.length} />
          </div>
        ) : null}

        <ul className="flex flex-col gap-3">
          {planLines.map((line) => (
            <li key={line.rxLineId}>
              <Card className="counter-medicine">
                {/* Ask by generic name, strength, form and release — that is what the counter stocks. */}
                <h2 className="text-slip font-bold">
                  {[
                    line.govt.askFor.genericName,
                    line.govt.askFor.strength,
                    line.govt.askFor.form,
                    line.govt.askFor.release,
                  ]
                    .filter(Boolean)
                    .join(' · ')}
                </h2>
                <p className="prescription-reference">
                  <Icon name="document" />
                  <span>{tr('collectionView.prescribed')} · {line.product.name}</span>
                </p>
                {line.hardStop ? <HardStopBanner /> : null}

                {line.status === 'pending' ? (
                  <div className="counter-answers">
                    <BigButton icon="check" onClick={() => onGot(line)}>
                      {tr('action.gotIt')}
                    </BigButton>
                    <BigButton variant="danger" icon="cross" onClick={() => onNotGiven(line)}>
                      {tr('action.notGiven')}
                    </BigButton>
                  </div>
                ) : lastTap?.rxLineId === line.rxLineId ? (
                  <UndoToast
                    message={tr(line.status === 'not_got' ? 's5.markedNotGiven' : 's5.markedGot', {
                      name: line.product.name,
                    })}
                    onUndo={onUndo}
                  />
                ) : (
                  <p className="counter-answer">
                    <Icon name={line.status === 'not_got' ? 'cross' : 'check'} />
                    {line.status === 'not_got' ? tr('action.notGiven') : tr('action.gotIt')}
                  </p>
                )}
              </Card>
            </li>
          ))}
        </ul>

        <div className="collection-actions">
          {unanswered > 0 ? <p>{tr('s5.answerAll')}</p> : null}
          <BigButton
            icon="counter"
            disabled={unanswered > 0}
            onClick={() => {
              // Answers are final now (no more undo here): send the anonymous taps so the department radar
              // on other phones sees them. Offline -> they stay queued and go on the next reconnect.
              if (typeof localStorage !== 'undefined') void flushSignals(localStorage)
              setStep(anyMissing ? 'replan' : 'summary')
            }}
          >
            {tr('s5.allAnswered')}
          </BigButton>
          <BigButton variant="secondary" onClick={() => setStep('plan')}>
            {tr('common.back')}
          </BigButton>
        </div>
      </main>
    </AppShell>
  )
}
