import { useEffect, useRef, useState } from 'react'
import About from './screens/About'
import Radar from './screens/Radar'
import Sources from './screens/Sources'
import S10Counter from './screens/S10Counter'
import S11Strip from './screens/S11Strip'
import S1Home from './screens/S1Home'
import S2Capture from './screens/S2Capture'
import S3Confirm from './screens/S3Confirm'
import S4Plan from './screens/S4Plan'
import S5Slip from './screens/S5Slip'
import S6Replan from './screens/S6Replan'
import S7Summary from './screens/S7Summary'
import UiGallery from './screens/UiGallery'
import { refreshLiveStock } from './data/liveStock'
import { watchSignalSync } from './data/signalsSync'
import { useSession } from './store'
import { LangProvider } from './ui'

/**
 * No router (PLAN §4.2): the patient journey switches on `step` from the session store,
 * and only the side screens use a hash route.
 */
export default function App() {
  const [hash, setHash] = useState(() => window.location.hash)
  const step = useSession((s) => s.step)
  const lang = useSession((s) => s.lang)

  useEffect(() => {
    document.documentElement.lang = lang
  }, [lang])

  // Once per app start (#38, #41): warm the outlet-sheet cache, and send queued patient taps now and on every
  // reconnect. Both have timeouts, never throw, and the app works fully without them.
  useEffect(() => {
    void refreshLiveStock(localStorage)
    return watchSignalSync(localStorage)
  }, [])

  useEffect(() => {
    const onHashChange = () => setHash(window.location.hash)
    window.addEventListener('hashchange', onHashChange)
    return () => window.removeEventListener('hashchange', onHashChange)
  }, [])

  let screen
  if (hash === '#ui') {
    screen = <UiGallery />
  } else if (hash === '#radar') {
    screen = <Radar />
  } else if (hash === '#sources') {
    screen = <Sources />
  } else if (hash === '#about') {
    screen = <About />
  } else if (hash === '#strip') {
    screen = <S11Strip />
  } else if (hash === '#counter') {
    screen = <S10Counter />
  } else {
    switch (step) {
      case 'capture':
        screen = <S2Capture />
        break
      case 'confirm':
        screen = <S3Confirm />
        break
      case 'plan':
        screen = <S4Plan />
        break
      case 'slip':
        screen = <S5Slip />
        break
      case 'replan':
        screen = <S6Replan />
        break
      case 'summary':
        screen = <S7Summary />
        break
      default:
        screen = <S1Home />
    }
  }

  const screenType = screen.type
  const previousScreen = useRef(screenType)
  useEffect(() => {
    if (previousScreen.current === screenType) return
    previousScreen.current = screenType
    const heading = document.querySelector<HTMLElement>('main h1')
    if (heading) {
      heading.tabIndex = -1
      heading.focus({ preventScroll: true })
    }
    window.scrollTo(0, 0)
  }, [screenType])

  return <LangProvider lang={lang}>{screen}</LangProvider>
}
