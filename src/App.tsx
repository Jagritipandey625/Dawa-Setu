import { useEffect, useState } from 'react'
import UiGallery from './screens/UiGallery'
import { AppShell, DemoRibbon, Footer, useT } from './ui'

// Placeholder home screen until the step machine (#5) and S1 (#15) land.
// All text comes from src/i18n (#4).
function Home() {
  const tr = useT()
  return (
    <AppShell>
      <DemoRibbon />
      <main className="flex flex-1 flex-col justify-center gap-3 p-6">
        <h1 className="text-4xl font-bold">{tr('app.name')}</h1>
        <p className="text-base">{tr('app.tagline')}</p>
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

export default function App() {
  const [hash, setHash] = useState(() => window.location.hash)

  useEffect(() => {
    const onHashChange = () => setHash(window.location.hash)
    window.addEventListener('hashchange', onHashChange)
    return () => window.removeEventListener('hashchange', onHashChange)
  }, [])

  return hash === '#ui' ? <UiGallery /> : <Home />
}
