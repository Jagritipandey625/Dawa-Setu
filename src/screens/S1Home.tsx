import { useEffect, useMemo, useRef, useState } from 'react'
import type { Outlet } from '../core/types'
import { useSession } from '../store'
import { AppShell, BigButton, Icon, useLang, useT, type IconName } from '../ui'
import { useBundle } from './useBundle'

const DEFAULT_FACILITY_ID = 'govt_osm_way_212503396'

function FacilityPicker({ facilities, onPick, onClose }: {
  facilities: Outlet[]
  onPick: (o: Outlet) => void
  onClose: () => void
}) {
  const tr = useT()
  const lang = useLang()
  const [query, setQuery] = useState('')
  const needle = query.trim().toLowerCase()
  const matches = facilities.filter((f) => `${f.name} ${f.nameHi ?? ''}`.toLowerCase().includes(needle)).slice(0, 30)

  return (
    <div id="facility-picker" className="facility-picker">
      <label className="search-field">
        <Icon name="search" />
        <input autoFocus placeholder={tr('s1.searchHospital')} value={query}
          onChange={(e) => setQuery(e.target.value)} aria-label={tr('s1.searchHospital')} />
      </label>
      <ul>
        {matches.map((f) => (
          <li key={f.id}>
            <button type="button" onClick={() => onPick(f)}>
              <Icon name="hospital" />{lang === 'hi' ? f.nameHi ?? f.name : f.name}
            </button>
          </li>
        ))}
      </ul>
      {matches.length === 0 && <p role="status">{tr('home.noHospitals')}</p>}
      <BigButton variant="secondary" onClick={onClose}>{tr('common.back')}</BigButton>
    </div>
  )
}

function ActionCard({ tone, icon, title, detail, onClick, disabled }: {
  tone: 'green' | 'gold' | 'blue'
  icon: IconName
  title: string
  detail: string
  onClick: () => void
  disabled?: boolean
}) {
  return (
    <button type="button" className={`action-card action-${tone}`} disabled={disabled} onClick={onClick}>
      <span className="action-icon"><Icon name={icon} /></span>
      <span className="action-copy"><strong>{title}</strong><span>{detail}</span></span>
      <Icon name="arrow" className="action-arrow" />
    </button>
  )
}

export default function S1Home() {
  const tr = useT()
  const lang = useLang()
  const { bundle, error } = useBundle()
  const facility = useSession((s) => s.facility)
  const setFacility = useSession((s) => s.setFacility)
  const setStep = useSession((s) => s.setStep)
  const [picking, setPicking] = useState(false)
  const changeButton = useRef<HTMLButtonElement>(null)

  useEffect(() => {
    if (!bundle || facility) return
    const fallback = bundle.outletById.get(DEFAULT_FACILITY_ID) ?? bundle.outlets.find((o) => o.kind === 'govt')
    if (fallback) setFacility(fallback)
  }, [bundle, facility, setFacility])

  const govtFacilities = useMemo(() => bundle?.outlets.filter((o) => o.kind === 'govt') ?? [], [bundle])
  const facilityName = facility && (lang === 'hi' ? facility.nameHi ?? facility.name : facility.name)
  const levelLabel = facility?.level && tr(`level.${facility.level}`)
  const campusKendra = facility?.lowCostOnCampus?.some((c) => c.kind === 'ja')
  function closePicker() {
    setPicking(false)
    changeButton.current?.focus()
  }

  return (
    <AppShell wide>
      <main className="home-main">
        <header className="home-hero">
          <img className="hero-art" src="/prescription-hero.jpg" alt="" fetchPriority="high" width="1100" height="733" />
          <div className="hero-copy">
            <p className="region"><Icon name="mapPin" />{tr('home.region')}</p>
            <h1>{tr('home.title')} <em>{tr('home.titleAccent')}</em></h1>
            <p className="hero-description">{tr('home.intro')}</p>
          </div>
        </header>

        <section className="facility-panel" aria-labelledby="hospital-title">
          <div className="facility-row">
            <span className="facility-icon"><Icon name="hospital" /></span>
            <div className="facility-copy">
              <p className="field-label">{tr('home.facility')}</p>
              <h2 id="hospital-title">{facilityName ?? tr(error ? 'common.dataError' : bundle ? 's1.whichHospital' : 'common.loading')}</h2>
              <div className="facility-meta">
                {levelLabel && !facilityName?.includes(levelLabel) && <span>{levelLabel}</span>}
                {campusKendra && <span className="campus-note"><Icon name="mapPin" />{tr('s1.onCampusKendra')}</span>}
              </div>
            </div>
            <button className="change-facility" type="button" ref={changeButton} disabled={!bundle}
              aria-expanded={picking} aria-controls={picking ? 'facility-picker' : undefined}
              onClick={() => setPicking(!picking)}>
              {tr(picking ? 'common.close' : 'common.change')}<Icon name={picking ? 'cross' : 'refresh'} />
            </button>
          </div>
          {picking && <FacilityPicker facilities={govtFacilities} onPick={(f) => { setFacility(f); closePicker() }} onClose={closePicker} />}
        </section>

        <section aria-labelledby="actions-title">
          <h2 className="section-title" id="actions-title">{tr('home.actions')}</h2>
          <div className="action-grid">
            <ActionCard tone="green" icon="camera" title={tr('home.photo')} detail={tr('home.photoHint')}
              disabled={!bundle || !facility} onClick={() => setStep('capture')} />
            <ActionCard tone="gold" icon="search" title={tr('home.search')} detail={tr('home.searchHint')}
              disabled={!bundle || !facility} onClick={() => setStep('confirm')} />
            <ActionCard tone="blue" icon="scan" title={tr('home.strip')} detail={tr('home.stripHint')}
              onClick={() => { window.location.hash = '#strip' }} />
          </div>
        </section>
      </main>
    </AppShell>
  )
}
