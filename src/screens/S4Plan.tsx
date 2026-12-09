import { useState, type ReactNode } from 'react'
import { formatDistance, mapsUrl } from '../core/geo'
import type { PlanLine, Product, RankedOutlet } from '../core/types'
import { useSession } from '../store'
import {
  AppShell, BigButton, compositionText, HardStopBanner, Icon, SourceChip, StockBadge,
  useLang, useT,
} from '../ui'
import { RefreshStock } from './RefreshStock'
import './medicinePlan.css'

export function DistanceText({ ranked }: { ranked: RankedOutlet }) {
  const tr = useT()
  const d = formatDistance(ranked.distanceKm, ranked.outlet.locationAccuracyKm)
  if (!d) return null
  const key = d.approximate ? 's6.distanceAbout' : 's6.distanceExact'
  return (
    <span className="plan-distance">
      <span className="plan-field-label">{tr('planView.distance')}</span>
      <span>{tr(key, { value: d.value, unit: d.unit })}</span>
    </span>
  )
}

export function OutletRow({ ranked, now }: { ranked: RankedOutlet; now: Date }) {
  const tr = useT()
  const lang = useLang()
  const { outlet, outlook } = ranked
  const name = lang === 'hi' ? outlet.nameHi ?? outlet.name : outlet.name

  return (
    <li className="plan-outlet">
      <div className="plan-outlet-heading">
        <Icon name={outlet.kind === 'govt' ? 'hospital' : 'counter'} />
        <strong>{name}</strong>
      </div>
      <div className="plan-outlet-stock">
        <StockBadge
          confidence={outlook.confidence}
          outlook={outlook}
          lastUpdatedAt={outlook.newest?.ts ?? null}
          source={outlook.newest?.source}
          now={now}
          demo={ranked.stock?.dataSource !== 'live_sheet'}
        />
      </div>
      <DistanceText ranked={ranked} />
      <a className="plan-map" href={mapsUrl(outlet.lat, outlet.lng)} target="_blank" rel="noreferrer">
        <Icon name="mapPin" />{tr('s6.openInMaps')}<span className="sr-only"> · {name}</span>
      </a>
    </li>
  )
}

/** The first entry is the planner's first stop. Expanding the list retains its original order. */
export function OutletList({ outlets, now }: { outlets: RankedOutlet[]; now: Date }) {
  const tr = useT()
  const [first, ...others] = outlets
  if (!first) return null
  return (
    <div className="plan-outlets">
      <ul><OutletRow ranked={first} now={now} /></ul>
      {others.length > 0 && (
        <details className="plan-other-locations">
          <summary>{tr('planView.otherLocations', { n: others.length })}<span className="plan-chevron" /></summary>
          <ul>
            {others.map((other) => <OutletRow key={other.outlet.id} ranked={other} now={now} />)}
          </ul>
        </details>
      )}
    </div>
  )
}

export function Price({ ppu, product }: { ppu: number | null; product?: Product }) {
  const tr = useT()
  if (ppu == null) return <span className="text-base text-grey">{tr('price.notAvailable')}</span>
  const demo = product?.priceSource === 'demo'
  return (
    <span className="plan-price">
      <strong>{tr('price.perUnit', { price: ppu.toFixed(2) })}</strong>
      {product?.priceSource && (
        <SourceChip source={{
          id: product.priceSource,
          label: demo ? tr('demo.price') : product.priceSource === 'pmbi_mrp' ? 'PMBI MRP' : product.priceSource,
          date: product.priceDate,
          demo,
        }} />
      )}
    </span>
  )
}

function OptionDetails({ title, description, tier, open, children }: {
  title: string
  description: string
  tier: 'low-cost' | 'private'
  open?: boolean
  children: ReactNode
}) {
  return (
    <details className={`plan-tier plan-option plan-${tier}`} open={open}>
      <summary className="plan-tier-heading">
        <span className="plan-tier-symbol"><Icon name={tier === 'low-cost' ? 'counter' : 'pill'} /></span>
        <span className="plan-tier-title"><strong>{title}</strong><small>{description}</small></span>
        <span className="plan-chevron" />
      </summary>
      <div className="plan-option-body">{children}</div>
    </details>
  )
}

export function PlanCard({ line, now }: { line: PlanLine; now: Date }) {
  const tr = useT()
  const { govt, ja } = line
  const askName = [govt.askFor.genericName, govt.askFor.strength].filter(Boolean).join(' ')
  const askForm = [govt.askFor.form, govt.askFor.release].filter(Boolean).join(' · ')
  const composition = compositionText(line.product.components, line.product.dosageForm, line.product.releaseType)
  const shownAtCounter = govt.listed && govt.match === 'exact' && composition === [askName, askForm].filter(Boolean).join(' · ')
  const level = govt.counter?.outlet.level

  return (
    <article className="plan-medicine">
      <header className="plan-medicine-heading">
        <span className="plan-medicine-symbol"><Icon name="pill" /></span>
        <div>
          <p className="plan-prescribed-label">{tr('planView.prescription')}</p>
          <h2>{line.product.name}</h2>
          {composition && !shownAtCounter && <p className="plan-composition">{composition}</p>}
        </div>
      </header>
      {line.hardStop && <div className="plan-warning"><HardStopBanner /></div>}

      <section className="plan-tier plan-free">
        <div className="plan-tier-heading">
          <span className="plan-tier-symbol"><Icon name="hospital" /></span>
          <h3 className="plan-tier-title">{tr('planView.freeCounter')}</h3>
          {!govt.listed && <span className="plan-unlisted"><Icon name="info" />{tr('govt.notListed')}</span>}
        </div>
        <div className="plan-free-body">
          {govt.listed && <div className="plan-instruction">
            {govt.match === 'molecule_form' ? (
              <p className="plan-listing">{tr('govt.listedMoleculeForm')}</p>
            ) : (
              <>
                <p className="plan-ask-label">{tr('s4.askAtCounter')}</p>
                <p className="plan-ask-name">{askName}</p>
                {askForm && <p className="plan-ask-form">{askForm}</p>}
                <p className="plan-listing">{tr('govt.listedFree', { level: level ? tr(`level.${level}`) : '' })}</p>
              </>
            )}
          </div>}
          <div className="plan-list-sources">
            {govt.listed && govt.sources.map((source) => <SourceChip source={source} key={source.id} />)}
            <p>{tr('govt.nationalListNote')}</p>
          </div>
          {govt.counter && (govt.listed ? (
            <ul className="plan-counter-location"><OutletRow ranked={govt.counter} now={now} /></ul>
          ) : (
            <details className="plan-counter-details">
              <summary>{tr('planView.hospitalDetails')}<span className="plan-chevron" /></summary>
              <ul className="plan-counter-location"><OutletRow ranked={govt.counter} now={now} /></ul>
            </details>
          ))}
        </div>
      </section>

      {!line.hardStop && ja && (
        <OptionDetails tier="low-cost" title={tr('planView.lowCost')} description={tr('planView.lowCostLocations')} open={!govt.listed}>
          <div className="plan-alternative">
            <div>
              <h4>{ja.product.name}</h4>
              <p>{tr('alt.sameComposition')}</p>
            </div>
            <div className="plan-price-block">
              <Price ppu={ja.ppu} product={ja.product} />
              {ja.saving != null && (
                <p className="plan-saving">
                  {tr('s4.saving', { amount: ja.saving.toFixed(2) })}
                  <small>{tr('s4.savingSource')}</small>
                </p>
              )}
            </div>
          </div>
          <OutletList outlets={ja.outlets} now={now} />
        </OptionDetails>
      )}
      {!line.hardStop && line.private && (
        <OptionDetails tier="private" title={tr('planView.private')} description={tr('planView.privateDetails')}>
          <p className="text-base text-grey">{tr('price.notAvailable')}</p>
          <OutletList outlets={line.private.outlets} now={now} />
        </OptionDetails>
      )}
    </article>
  )
}

export default function S4Plan() {
  const tr = useT()
  const planLines = useSession((s) => s.planLines)
  const setStep = useSession((s) => s.setStep)
  const [now] = useState(() => new Date())

  return (
    <AppShell className="plan-frame">
      <main className="medicine-plan">
        <header className="plan-header">
          <div>
            <h1>{tr('s4.title')}</h1>
            <p>{tr(planLines.length === 1 ? 'planView.oneMedicine' : 'planView.medicines', { n: planLines.length })}</p>
          </div>
          <BigButton icon="counter" full={false} onClick={() => setStep('slip')}>{tr('s4.goToSlip')}</BigButton>
        </header>
        <ul className="plan-medicines">
          {planLines.map((line) => (
            <li key={line.rxLineId}><PlanCard line={line} now={now} /></li>
          ))}
        </ul>
        <div className="plan-tools">
          <BigButton variant="secondary" onClick={() => setStep('confirm')}>{tr('common.back')}</BigButton>
          <RefreshStock />
        </div>
      </main>
    </AppShell>
  )
}
