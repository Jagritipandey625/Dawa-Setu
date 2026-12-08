import { useMemo, useState } from 'react'
import type { Product } from '../core/types'
import { useSession } from '../store'
import { AppShell, BigButton, Card, CompositionLine, DemoRibbon, Footer, Icon, useT } from '../ui'
import { buildDemoPlan } from './demoPlan'
import { useBundle } from './useBundle'

/** Medicines on the generated demo prescription (data/demo/demo_cases.json), for the live demo. */
const DEMO_PRODUCT_IDS = ['p_15042', 'p_1721', 'p_32626', 'p_19307', 'p_33839']

/**
 * TEMPORARY search: plain substring over names and aliases, until the fuzzy name matcher (#9) lands.
 * Candidates are only ever offered — the patient taps one (human gate 1), nothing is pre-selected.
 */
function search(products: readonly Product[], query: string): Product[] {
  const q = query.trim().toLowerCase()
  if (q.length < 2) return []
  const hits: Product[] = []
  for (const p of products) {
    if (p.name.toLowerCase().includes(q) || p.aliases.some((a) => a.toLowerCase().includes(q))) {
      hits.push(p)
      if (hits.length === 3) break
    }
  }
  return hits
}

export default function S3Confirm() {
  const tr = useT()
  const { bundle } = useBundle()
  const [query, setQuery] = useState('')

  const rxLines = useSession((s) => s.rxLines)
  const addRxLine = useSession((s) => s.addRxLine)
  const chooseCandidate = useSession((s) => s.chooseCandidate)
  const facility = useSession((s) => s.facility)
  const setPlanLines = useSession((s) => s.setPlanLines)
  const setStep = useSession((s) => s.setStep)

  const candidates = useMemo(
    () => (bundle ? search(bundle.products, query) : []),
    [bundle, query],
  )

  const confirmed = rxLines.filter((l) => l.chosen)

  function addProduct(product: Product) {
    const id = addRxLine(product.name, [product])
    chooseCandidate(id, product)
    setQuery('')
  }

  function fillDemoPrescription() {
    if (!bundle) return
    for (const id of DEMO_PRODUCT_IDS) {
      const product = bundle.byId.get(id)
      if (product) addProduct(product)
    }
  }

  function seePlan() {
    if (!bundle || !facility) return
    const lines = useSession
      .getState()
      .rxLines.filter((l): l is typeof l & { chosen: Product } => l.chosen !== null)
      .map((l) => ({ id: l.id, chosen: l.chosen }))
    setPlanLines(buildDemoPlan({ bundle, facility, now: new Date() }, lines))
    setStep('plan')
  }

  return (
    <AppShell>
      <DemoRibbon />
      <main className="flex flex-1 flex-col gap-4 p-4">
        <h1 className="text-2xl font-bold">{tr('s3.title')}</h1>
        <p className="text-base text-grey">{tr('s3.tapTheOne')}</p>

        <input
          className="min-h-12 w-full rounded-xl border-2 border-grey-tint bg-white px-4 text-base"
          placeholder={tr('s3.typeToSearch')}
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          aria-label={tr('s3.typeToSearch')}
        />

        {query.trim().length >= 2 && candidates.length === 0 ? (
          <p className="text-base text-grey">{tr('s3.noMatch')}</p>
        ) : null}

        <ul className="flex flex-col gap-2">
          {candidates.map((p) => (
            <li key={p.id}>
              {/* Never pre-selected: the patient taps the medicine themselves. */}
              <button
                type="button"
                onClick={() => addProduct(p)}
                className="w-full rounded-xl border-2 border-teal bg-white p-3 text-left"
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

        {confirmed.length > 0 ? (
          <ul className="flex flex-col gap-2">
            {confirmed.map((line) => (
              <li key={line.id}>
                <Card>
                  <p className="text-base font-semibold">{line.chosen?.name}</p>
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
        ) : (
          <BigButton variant="secondary" icon="pill" onClick={fillDemoPrescription} disabled={!bundle}>
            {tr('demo.tag')}: {tr('s3.addMedicine')}
          </BigButton>
        )}

        <div className="mt-auto flex flex-col gap-2">
          <BigButton icon="check" disabled={confirmed.length === 0 || !facility} onClick={seePlan}>
            {tr('s3.seePlan')}
          </BigButton>
          <BigButton variant="secondary" onClick={() => setStep('home')}>
            <Icon name="refresh" /> {tr('common.back')}
          </BigButton>
        </div>
      </main>
      <Footer />
    </AppShell>
  )
}
