import { useMemo, useState } from 'react'
import type { Product } from '../core/types'
import { useSession } from '../store'
import { AppShell, ScreenHeading, BigButton, Card, CompositionLine, Icon, useT } from '../ui'
import { buildNameIndex, search as searchNames } from '../core/nameMatcher'
import { takeOcrNotice } from './ocrNotice'
import { buildPlan } from './plan'
import { useBundle } from './useBundle'
import './patientForms.css'

/** Medicines on the generated demo prescription (data/demo/demo_cases.json), for the live demo. */
const DEMO_PRODUCT_IDS = ['p_15042', 'p_1721', 'p_32626', 'p_19307', 'p_33839']

export default function S3Confirm() {
  const tr = useT()
  const { bundle, error } = useBundle()
  const [query, setQuery] = useState('')
  // Read once on arrival from S2: "couldn't read the photo" / "N lines unreadable".
  const [notice] = useState(takeOcrNotice)

  const rxLines = useSession((s) => s.rxLines)
  const addRxLine = useSession((s) => s.addRxLine)
  const chooseCandidate = useSession((s) => s.chooseCandidate)
  const removeRxLine = useSession((s) => s.removeRxLine)
  const facility = useSession((s) => s.facility)
  const setPlanLines = useSession((s) => s.setPlanLines)
  const setStep = useSession((s) => s.setStep)

  // Built once: the fuzzy matcher's index over every product name and alias (#9).
  const nameIndex = useMemo(() => (bundle ? buildNameIndex(bundle.products) : null), [bundle])

  const candidates = useMemo(
    () => (nameIndex ? searchNames(query, nameIndex, 3) : []),
    [nameIndex, query],
  )

  const confirmed = rxLines.filter((l) => l.chosen)
  /** Lines read from the photo that still wait for the patient's tap. */
  const pending = rxLines.filter((l) => !l.chosen)

  /** "None of these": drop the line and open type-ahead with what the photo said. */
  function noneOfThese(id: string, rawText: string) {
    removeRxLine(id)
    setQuery(rawText.replace(/^(tab|tablet|cap|capsule|syp|syrup|inj)\.?\s+/i, ''))
  }

  /** Type-ahead: the patient tapped this exact product, so it is their choice. Never added twice. */
  function addProduct(product: Product) {
    setQuery('')
    if (rxLines.some((l) => l.chosen?.id === product.id)) return
    const id = addRxLine(product.name, [product])
    chooseCandidate(id, product)
  }

  /**
   * The sample prescription: one line per medicine written on it, each with the matcher's real
   * shortlist. Nothing is chosen here — the patient still taps every medicine (human gate 1).
   */
  function fillDemoPrescription() {
    if (!bundle || !nameIndex) return
    for (const id of DEMO_PRODUCT_IDS) {
      const written = bundle.byId.get(id)
      if (!written) continue
      const shortlist = searchNames(written.name, nameIndex, 3)
      addRxLine(written.name, shortlist.length > 0 ? shortlist : [written])
    }
  }

  function seePlan() {
    if (!bundle || !facility) return
    const lines = useSession
      .getState()
      .rxLines.filter((l): l is typeof l & { chosen: Product } => l.chosen !== null)
      .map((l) => ({ id: l.id, chosen: l.chosen }))
    setPlanLines(buildPlan(bundle, facility, lines, new Date()))
    setStep('plan')
  }

  return (
    <AppShell>
      <main className="flex flex-1 flex-col gap-4 p-4">
        <ScreenHeading icon="search" title={tr('s3.title')}>
          <p className="text-base text-grey">{tr('s3.tapTheOne')}</p>
        </ScreenHeading>

        {notice ? (
          <p role="status" className="rounded-xl border-2 border-amber bg-amber-tint p-3 text-base">
            {notice.kind === 'failed' ? tr('s3.couldNotRead') : tr('s3.someUnreadable', { n: notice.n })}
          </p>
        ) : null}

        {pending.map((line) => (
          <Card key={line.id}>
            <p className="form-section-title"><Icon name="document" />{tr('s3.fromPhoto', { text: line.rawText })}</p>
            {line.candidates.length === 0 ? <p className="mt-1 text-base">{tr('s3.noMatch')}</p> : null}
            <ul className="mt-2 flex flex-col gap-2">
              {line.candidates.map((p) => (
                <li key={p.id}>
                  {/* Never pre-selected: the patient taps the medicine on their prescription (human gate 1). */}
                  <button
                    type="button"
                    onClick={() => chooseCandidate(line.id, p)}
                    className="min-h-12 w-full rounded-xl candidate bg-white p-3 text-left"
                  >
                    <span className="text-base font-semibold">{p.name}</span>
                    <CompositionLine
                      components={p.components}
                      dosageForm={p.dosageForm}
                      releaseType={p.releaseType}
                      className="mt-1 text-sm font-normal text-grey"
                    />
                  </button>
                </li>
              ))}
            </ul>
            <BigButton variant="secondary" className="mt-2" onClick={() => noneOfThese(line.id, line.rawText)}>
              {tr('s3.noneOfThese')}
            </BigButton>
          </Card>
        ))}

        <section className="medicine-finder">
          <h2 className="form-section-title"><Icon name="search" />{tr('s3.addMedicine')}</h2>
          <label className="search-field">
            <Icon name="search" />
            <input
              type="search"
              autoComplete="off"
              autoCapitalize="none"
              autoCorrect="off"
              spellCheck={false}
              className="text-base"
              placeholder={tr('s3.typeToSearch')}
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              onFocus={(event) => {
                if (window.matchMedia('(max-width: 760px)').matches) {
                  event.currentTarget.scrollIntoView({ block: 'start' })
                }
              }}
              aria-label={tr('s3.typeToSearch')}
            />
          </label>

          <p role="status" className={query.trim() && candidates.length === 0 ? 'text-base text-grey' : 'sr-only'}>
            {query.trim() && (
              !bundle ? tr(error ? 'common.dataError' : 'common.loading')
                : candidates.length ? tr('s3.suggestionCount', { n: candidates.length })
                : tr(/\p{Script=Devanagari}/u.test(query) ? 's3.searchInEnglish' : 's3.noMatch')
            )}
          </p>

          <ul className="finder-results">
            {candidates.map((p) => (
              <li key={p.id}>
                {/* Never pre-selected: the patient taps the medicine themselves. */}
                <button
                  type="button"
                  onClick={() => addProduct(p)}
                  className="w-full rounded-xl candidate bg-white p-3 text-left"
                >
                  <span className="text-base font-semibold">{p.name}</span>
                  <CompositionLine
                    components={p.components}
                    dosageForm={p.dosageForm}
                    releaseType={p.releaseType}
                    className="mt-1 text-sm font-normal text-grey"
                  />
                </button>
              </li>
            ))}
          </ul>
        </section>

        {confirmed.length > 0 ? (
          <section className="confirmed-medicines">
            <h2 className="form-section-title"><Icon name="check" />{tr('s3.selected', { n: confirmed.length })}</h2>
            <ul className="flex flex-col gap-2">
              {confirmed.map((line) => (
                <li key={line.id}>
                  <Card>
                    <div className="flex items-start justify-between gap-2">
                      <p className="text-base font-semibold">{line.chosen?.name}</p>
                      <button
                        type="button"
                        onClick={() => removeRxLine(line.id)}
                        className="min-h-12 min-w-12 shrink-0 px-2 text-sm font-semibold text-grey underline"
                      >
                        {tr('s3.remove')}
                      </button>
                    </div>
                    {line.chosen ? (
                      <CompositionLine
                        components={line.chosen.components}
                        dosageForm={line.chosen.dosageForm}
                        releaseType={line.chosen.releaseType}
                        className="mt-1 text-sm font-normal text-grey"
                      />
                    ) : null}
                  </Card>
                </li>
              ))}
            </ul>
          </section>
        ) : null}
        {rxLines.length === 0 ? (
          <BigButton variant="secondary" icon="pill" onClick={fillDemoPrescription} disabled={!nameIndex}>
            {tr('demo.tag')} · {tr('s3.sample')}
          </BigButton>
        ) : null}

        <div className="mt-auto flex flex-col gap-2">
          <BigButton icon="check" disabled={confirmed.length === 0 || !facility} onClick={seePlan}>
            {tr('s3.seePlan')}
          </BigButton>
          <BigButton variant="secondary" onClick={() => setStep('home')}>
            <Icon name="arrow" className="rotate-180" /> {tr('common.back')}
          </BigButton>
        </div>
      </main>
    </AppShell>
  )
}
