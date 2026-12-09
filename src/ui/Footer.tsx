import { Icon } from './icons'
import { useT } from './lang'

export function Footer({ onHome }: { onHome: () => void }) {
  const tr = useT()
  return (
    <footer className="app-footer">
      <div className="footer-inner">
        <div className="footer-identity">
          <div className="footer-brand">
            <img src="/favicon.svg" alt="" width="40" height="40" />
            <strong>{tr('app.name')}</strong>
          </div>
          <p><Icon name="mapPin" />{tr('home.region')}</p>
        </div>
        <section>
          <h2>{tr('shell.patients')}</h2>
          <button type="button" onClick={onHome}>{tr('nav.patient')}</button>
          <a href="#strip">{tr('home.strip')}</a>
        </section>
        <section>
          <h2>{tr('shell.tools')}</h2>
          <a href="#radar">{tr('nav.radar')}</a>
          <a href="#counter">{tr('counter.title')}</a>
        </section>
        <section>
          <h2>{tr('shell.information')}</h2>
          <a href="#sources">{tr('about.sources')}</a>
          <a href="#about">{tr('nav.about')}</a>
        </section>
      </div>
    </footer>
  )
}
