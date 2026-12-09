import type { ReactNode } from 'react'
import { LANGS } from '../i18n/strings'
import { useSession } from '../store'
import { Footer } from './Footer'
import { Icon } from './icons'
import { useLang, useT } from './lang'

export function AppShell({
  children,
  wide = false,
  className = '',
}: {
  children: ReactNode
  wide?: boolean
  className?: string
}) {
  const tr = useT()
  const lang = useLang()
  const setLang = useSession((s) => s.setLang)
  const setStep = useSession((s) => s.setStep)
  const hash = window.location.hash
  const goHome = () => {
    setStep('home')
    window.location.hash = ''
  }

  return (
    <div className="app-shell">
      <header className="masthead">
        <div className="masthead-inner">
          <button type="button" className="wordmark" onClick={goHome} aria-label={tr('app.name')}>
            <img src="/favicon.svg" alt="" width="46" height="46" />
            <span className="brand-copy">
              <strong>{tr('app.name')}</strong>
              <span>{tr('shell.service')}</span>
            </span>
          </button>
          <div className="language-switch" role="group" aria-label={tr('nav.language')}>
            <Icon name="language" />
            {LANGS.map((l) => (
              <button key={l} type="button" lang={l} aria-pressed={lang === l} onClick={() => setLang(l)}>
                {tr(l === 'hi' ? 'lang.hi' : 'lang.en')}
              </button>
            ))}
          </div>
        </div>
        <div className="nav-band">
          <nav className="site-nav" aria-label={tr('shell.navigation')}>
            <button type="button" onClick={goHome} aria-current={!hash ? 'page' : undefined}>
              <Icon name="home" /><span>{tr('nav.patient')}</span>
            </button>
            <a href="#radar" aria-current={hash === '#radar' ? 'page' : undefined} aria-label={tr('nav.radar')}>
              <Icon name="radar" /><span className="nav-full">{tr('nav.radar')}</span><span className="nav-short">{tr('shell.shortRadar')}</span>
            </a>
            <a href="#sources" aria-current={hash === '#sources' ? 'page' : undefined} aria-label={tr('about.sources')}>
              <Icon name="document" /><span className="nav-full">{tr('about.sources')}</span><span className="nav-short">{tr('shell.shortSources')}</span>
            </a>
            <a href="#about" aria-current={hash === '#about' ? 'page' : undefined}>
              <Icon name="info" /><span>{tr('nav.about')}</span>
            </a>
          </nav>
        </div>
      </header>
      <div className={`screen-frame ${wide ? 'screen-wide' : ''} ${className}`}>
        {children}
      </div>
      <Footer onHome={goHome} />
    </div>
  )
}
