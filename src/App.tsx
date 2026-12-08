import { useEffect, useState } from 'react'
import UiGallery from './screens/UiGallery'
import { useSession, type Step } from './store'
import { AppShell, BigButton, DemoRibbon, Footer, LangProvider, useT } from './ui'

/**
 * No router (PLAN §4.2): the main journey switches on `step` from the session store,
 * and only the side screens use a hash route.
 * `#radar`, `#counter`, `#strip` and `#about` arrive with their own issues (#27, #33, #44, #26).
 */

// Placeholder home screen until S1 lands (#15). All text comes from src/i18n (#4).
function Home() {
  const tr = useT()
  const reset = useSession((s) => s.reset)

  return (
    <AppShell>
      <DemoRibbon />
      <main className="flex flex-1 flex-col justify-center gap-4 p-6">
        <h1 className="text-4xl font-bold">{tr('app.name')}</h1>
        <p className="text-base">{tr('app.tagline')}</p>
        <BigButton variant="secondary" icon="refresh" onClick={reset}>
          {tr('action.newPrescription')}
        </BigButton>
        <p className="text-sm text-grey">
          <a className="underline" href="#ui">
            /#ui
          </a>
        </p>
      </main>
      <Footer />
    </AppShell>
  )
}

/** Stand-in for the screens that are not built yet; shows the step id, not patient copy. */
function StepPlaceholder({ step }: { step: Step }) {
  const reset = useSession((s) => s.reset)
  const tr = useT()

  return (
    <AppShell>
      <DemoRibbon />
      <main className="flex flex-1 flex-col justify-center gap-4 p-6">
        <p className="font-mono text-sm text-grey">step: {step}</p>
        <BigButton variant="secondary" icon="refresh" onClick={reset}>
          {tr('action.newPrescription')}
        </BigButton>
      </main>
      <Footer />
    </AppShell>
  )
}

export default function App() {
  const [hash, setHash] = useState(() => window.location.hash)
  const step = useSession((s) => s.step)
  const lang = useSession((s) => s.lang)

  useEffect(() => {
    const onHashChange = () => setHash(window.location.hash)
    window.addEventListener('hashchange', onHashChange)
    return () => window.removeEventListener('hashchange', onHashChange)
  }, [])

  if (hash === '#ui') return <UiGallery />

  return (
    <LangProvider lang={lang}>
      {step === 'home' ? <Home /> : <StepPlaceholder step={step} />}
    </LangProvider>
  )
}
