import { useSession } from '../store'
import { AppShell, BigButton, Card, DemoRibbon, Footer, Icon, useT } from '../ui'

/** What actually happened on this trip (#22). Counts only — no invented savings. */
export default function S7Summary() {
  const tr = useT()
  const planLines = useSession((s) => s.planLines)
  const reset = useSession((s) => s.reset)
  const setStep = useSession((s) => s.setStep)

  const count = (status: string) => planLines.filter((l) => l.status === status).length

  return (
    <AppShell>
      <DemoRibbon />
      <main className="flex flex-1 flex-col gap-4 p-4">
        <h1 className="text-2xl font-bold">{tr('s7.title')}</h1>

        <Card className="flex flex-col gap-2 text-base">
          <p>{tr('s7.gotFree', { n: count('got_govt') })}</p>
          <p>{tr('s7.gotJa', { n: count('got_ja') })}</p>
          <p>{tr('s7.gotPrivate', { n: count('got_private') })}</p>
          <p>{tr('s7.stillMissing', { n: count('not_got') })}</p>
        </Card>

        <Card className="flex items-start gap-2">
          <Icon name="info" className="mt-1 shrink-0 text-lg text-navy" />
          <p className="text-base">{tr('s7.sharedAnonymously')}</p>
        </Card>

        <div className="mt-auto flex flex-col gap-2">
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
      <Footer />
    </AppShell>
  )
}
