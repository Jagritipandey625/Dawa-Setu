import { useSession } from '../store'
import { AppShell, ScreenHeading, BigButton, Icon, useT } from '../ui'
import './collection.css'

const OUTCOMES = [
  { status: 'got_govt', icon: 'hospital', label: 'collectionView.freeCounter' },
  { status: 'got_ja', icon: 'counter', label: 'collectionView.janAushadhi' },
  { status: 'got_private', icon: 'pill', label: 'collectionView.privateShop' },
  { status: 'not_got', icon: 'clock', label: 'collectionView.outstanding' },
] as const

/** What actually happened on this trip (#22). Counts only — no invented savings. */
export default function S7Summary() {
  const tr = useT()
  const planLines = useSession((s) => s.planLines)
  const reset = useSession((s) => s.reset)
  const setStep = useSession((s) => s.setStep)

  const counts = { got_govt: 0, got_ja: 0, got_private: 0, not_got: 0, pending: 0 }
  for (const line of planLines) counts[line.status]++
  const collected = counts.got_govt + counts.got_ja + counts.got_private

  return (
    <AppShell>
      <main className="flex flex-1 flex-col gap-4 p-4">
        <ScreenHeading icon="document" title={tr('s7.title')} />

        <section className="collection-receipt" aria-labelledby="collection-total">
          <header>
            <h2 id="collection-total">{tr('collectionView.collected')}</h2>
            <p>{tr('collectionView.ofTotal', { n: collected, total: planLines.length })}</p>
          </header>
          <dl>
            {OUTCOMES.map(({ status, icon, label }) => (
              <div key={status}>
                <dt><Icon name={icon} />{tr(label)}</dt>
                <dd>{counts[status]}</dd>
              </div>
            ))}
          </dl>
        </section>

        <aside className="collection-note">
          <Icon name="info" className="mt-1 shrink-0 text-lg text-navy" />
          <p className="text-base">{tr('s7.sharedAnonymously')}</p>
        </aside>

        <div className="collection-actions">
          <BigButton variant="secondary" icon="info" onClick={() => (window.location.hash = '#strip')}>
            {tr('s1.checkStrip')}
          </BigButton>
          <BigButton
            icon="refresh"
            onClick={() => {
              reset()
              setStep('home')
            }}
          >
            {tr('action.newPrescription')}
          </BigButton>
        </div>
      </main>
    </AppShell>
  )
}
