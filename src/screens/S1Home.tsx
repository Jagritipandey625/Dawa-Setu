import { useEffect, useMemo, useState } from 'react'
import type { Outlet } from '../core/types'
import { LANGS } from '../i18n/strings'
import { useSession } from '../store'
import { AppShell, BigButton, Card, DemoRibbon, Footer, Icon, useT } from '../ui'
import { useBundle } from './useBundle'

/** Balrampur Hospital (District Hospital) — the facility the demo runs at. */
const DEFAULT_FACILITY_ID = 'govt_osm_way_212503396'

function FacilityPicker({
  facilities,
  onPick,
  onClose,
}: {
  facilities: Outlet[]
  onPick: (o: Outlet) => void
  onClose: () => void
}) {
  const tr = useT()
  const [query, setQuery] = useState('')

  const matches = useMemo(() => {
    const q = query.trim().toLowerCase()
    const list = q ? facilities.filter((f) => f.name.toLowerCase().includes(q)) : facilities
    return list.slice(0, 30)
  }, [facilities, query])

  return (
    <div className="flex flex-col gap-3">
      <input
        className="min-h-12 w-full rounded-xl border-2 border-grey-tint bg-white px-4 text-base"
        placeholder={tr('s1.searchHospital')}
        value={query}
        onChange={(e) => setQuery(e.target.value)}
        aria-label={tr('s1.searchHospital')}
      />
      <ul className="flex flex-col gap-2">
        {matches.map((f) => (
          <li key={f.id}>
            <button
              type="button"
              onClick={() => onPick(f)}
              className="flex min-h-12 w-full items-center gap-2 rounded-xl border border-grey-tint bg-white px-3 py-2 text-left text-base"
            >
              <Icon name="counter" className="shrink-0 text-lg text-teal" />
              <span>
                {f.nameHi ? `${f.nameHi} · ` : ''}
                {f.name}
              </span>
            </button>
          </li>
        ))}
      </ul>
      <BigButton variant="secondary" onClick={onClose}>
        {tr('common.back')}
      </BigButton>
    </div>
  )
}

export default function S1Home() {
  const tr = useT()
  const { bundle, error } = useBundle()
  const facility = useSession((s) => s.facility)
  const setFacility = useSession((s) => s.setFacility)
  const setStep = useSession((s) => s.setStep)
  const [picking, setPicking] = useState(false)
  const lang = useSession((s) => s.lang)
  const setLang = useSession((s) => s.setLang)

  // Default to the demo facility the first time, so the patient can start with one tap.
  useEffect(() => {
    if (!bundle || facility) return
    const fallback = bundle.outletById.get(DEFAULT_FACILITY_ID) ?? bundle.outlets.find((o) => o.kind === 'govt')
    if (fallback) setFacility(fallback)
  }, [bundle, facility, setFacility])

  const govtFacilities = useMemo(
    () => (bundle ? bundle.outlets.filter((o) => o.kind === 'govt') : []),
    [bundle],
  )

  const campusKendra = facility?.lowCostOnCampus?.find((c) => c.kind === 'ja') ?? null

  return (
    <AppShell>
      <DemoRibbon />
      <main className="flex flex-1 flex-col gap-4 p-4">
        <header className="pt-2">
          {/* Language switch: Hindi first. Each button is written in its own language. */}
          <div className="mb-2 flex justify-end gap-2" role="group">
            {LANGS.map((l) => (
              <button
                key={l}
                type="button"
                lang={l}
                aria-pressed={l === lang}
                onClick={() => setLang(l)}
                className={`min-h-12 rounded-xl border-2 px-4 text-base font-semibold ${
                  l === lang ? 'border-teal bg-teal text-white' : 'border-grey-tint bg-white text-navy'
                }`}
              >
                {tr(l === 'hi' ? 'lang.hi' : 'lang.en')}
              </button>
            ))}
          </div>
          <h1 className="text-3xl font-bold">{tr('app.name')}</h1>
          <p className="text-base text-grey">{tr('app.tagline')}</p>
        </header>

        {error ? <p className="text-base text-red">{tr('common.dataError')}</p> : null}
        {!bundle && !error ? <p className="text-base text-grey">{tr('common.loading')}</p> : null}

        {bundle ? (
          <Card>
            <h2 className="text-base font-bold">{tr('s1.whichHospital')}</h2>
            {picking ? (
              <div className="mt-3">
                <FacilityPicker
                  facilities={govtFacilities}
                  onPick={(f) => {
                    setFacility(f)
                    setPicking(false)
                  }}
                  onClose={() => setPicking(false)}
                />
              </div>
            ) : (
              <div className="mt-2 flex flex-col gap-2">
                <p className="text-lg font-semibold">
                  {facility?.nameHi ? `${facility.nameHi} · ` : ''}
                  {facility?.name ?? ''}
                </p>
                {facility?.level ? (
                  <p className="text-sm text-grey">{tr(`level.${facility.level}`)}</p>
                ) : null}
                {campusKendra ? (
                  <p className="flex items-center gap-2 text-sm text-teal">
                    <Icon name="mapPin" className="shrink-0" />
                    {tr('s1.onCampusKendra')}
                  </p>
                ) : null}
                <BigButton variant="secondary" icon="refresh" onClick={() => setPicking(true)}>
                  {tr('common.change')}
                </BigButton>
              </div>
            )}
          </Card>
        ) : null}

        <div className="mt-auto flex flex-col gap-3">
          <BigButton icon="camera" disabled={!bundle} onClick={() => setStep('capture')}>
            {tr('s1.takePhoto')}
          </BigButton>
          <BigButton variant="secondary" icon="pill" disabled={!bundle} onClick={() => setStep('confirm')}>
            {tr('s1.typeName')}
          </BigButton>
          <BigButton variant="secondary" icon="info" onClick={() => (window.location.hash = '#strip')}>
            {tr('s1.checkStrip')}
          </BigButton>
        </div>
      </main>
      <Footer />
    </AppShell>
  )
}
