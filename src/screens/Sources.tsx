import { useState } from 'react'
import type { BundleMeta } from '../data'
import type { Lang, StringKey } from '../i18n/strings'
import { AppShell, Icon, ScreenHeading, useLang, useT, type IconName } from '../ui'
import { useBundle } from './useBundle'
import './sourceDirectory.css'

type Dataset = BundleMeta['files'][number]
type Filter = 'all' | Dataset['kind']

const kindLabels = {
  all: 'sourceDirectory.all',
  real: 'sourceDirectory.real',
  derived: 'sourceDirectory.derived',
  demo: 'sourceDirectory.demo',
} as const

const datasets: Record<string, { title: StringKey; icon: IconName } | undefined> = {
  'products.min.json': { title: 'sourceDirectory.products', icon: 'pill' },
  'compositions.min.json': { title: 'sourceDirectory.compositions', icon: 'scan' },
  'safety.json': { title: 'sourceDirectory.safety', icon: 'alert' },
  'outlets.json': { title: 'sourceDirectory.outlets', icon: 'mapPin' },
  'free_lists.json': { title: 'sourceDirectory.freeLists', icon: 'hospital' },
  'nsq.json': { title: 'sourceDirectory.alerts', icon: 'document' },
  'stock.demo.json': { title: 'sourceDirectory.stock', icon: 'counter' },
  'radar.seed.json': { title: 'sourceDirectory.radar', icon: 'radar' },
}

function sourceDate(value: string, lang: Lang) {
  const monthOnly = /^\d{4}-\d{2}$/.test(value)
  if (!monthOnly && !/^\d{4}-\d{2}-\d{2}$/.test(value)) return value
  const date = new Date(monthOnly ? value + '-01T00:00:00Z' : value + 'T00:00:00Z')
  if (Number.isNaN(date.getTime())) return value
  return date.toLocaleDateString(lang === 'hi' ? 'hi-IN' : 'en-IN', {
    timeZone: 'UTC', day: monthOnly ? undefined : 'numeric', month: 'short', year: 'numeric',
  })
}

function DatasetRow({ file, title, expanded }: { file: Dataset; title: string; expanded: boolean }) {
  const tr = useT()
  const lang = useLang()
  return (
    <li>
      <details className="dataset-entry" open={expanded}>
        <summary>
          <span className={'dataset-icon dataset-icon-' + file.kind}><Icon name={datasets[file.name]?.icon ?? 'document'} /></span>
          <span className="dataset-identity">
            <strong>{title}</strong>
            <span className={'dataset-kind dataset-kind-' + file.kind}>{tr(kindLabels[file.kind])}</span>
          </span>
          <span className="dataset-count">{tr(file.sources.length === 1 ? 'sourceDirectory.oneSource' : 'sourceDirectory.sources', { n: file.sources.length })}</span>
          <Icon className="dataset-toggle" name="arrow" />
        </summary>
        {file.sources.length > 0 ? (
          <ul className="dataset-references">
            {file.sources.map(source => {
              const name = source.id === 'make_demo_data' ? tr('sourceDirectory.generated') : source.name
              return (
                <li key={source.id}>
                  <div className="dataset-field">
                    <span>{tr('sourceDirectory.name')}</span>
                    <strong lang={source.id === 'make_demo_data' ? lang : 'en'}>{name}</strong>
                  </div>
                  <div className="dataset-field">
                    <span>{tr('sourceDirectory.date')}</span>
                    {source.date ? <time dateTime={source.date}>{sourceDate(source.date, lang)}</time> : tr('sourceDirectory.unknownDate')}
                  </div>
                  {source.url ? (
                    <a className="dataset-source-link" href={source.url} target="_blank" rel="noreferrer" aria-label={tr('sourceDirectory.open') + ' · ' + name}>
                      {tr('sourceDirectory.open')} <Icon name="arrow" />
                    </a>
                  ) : <span className="dataset-missing-link">{tr('sourceDirectory.noLink')}</span>}
                </li>
              )
            })}
          </ul>
        ) : <p className="dataset-empty">{tr('sourceDirectory.noSources')}</p>}
      </details>
    </li>
  )
}

export default function Sources() {
  const tr = useT()
  const lang = useLang()
  const { bundle, error } = useBundle()
  const [query, setQuery] = useState('')
  const [filter, setFilter] = useState<Filter>('all')
  const term = query.trim().toLowerCase()
  const rows = (bundle?.meta.files ?? []).flatMap(file => {
    if (filter !== 'all' && file.kind !== filter) return []
    const descriptor = datasets[file.name]
    const title = descriptor ? tr(descriptor.title) : file.name
    const fields = [title, file.name, ...file.sources.flatMap(s => [s.id, s.name])]
    if (file.sources.some(s => s.id === 'make_demo_data')) fields.push(tr('sourceDirectory.generated'))
    return fields.some(field => field.toLowerCase().includes(term)) ? [{ file, title }] : []
  })

  return (
    <AppShell wide className="source-directory-frame">
      <main className="source-directory">
        <ScreenHeading icon="document" title={tr('about.sources')}>
          <p>{tr('sourceDirectory.intro')}</p>
        </ScreenHeading>
        {!bundle ? <p role="status">{tr(error ? 'common.dataError' : 'common.loading')}</p> : (
          <section className="dataset-panel" aria-label={tr('about.sources')}>
            <div className="dataset-filters" role="group" aria-label={tr('sourceDirectory.filter')}>
              {(['all', 'real', 'derived', 'demo'] as const).map(kind => (
                <button key={kind} type="button" aria-pressed={filter === kind} onClick={() => setFilter(kind)}>
                  {tr(kindLabels[kind])}
                </button>
              ))}
            </div>
            <div className="dataset-tools">
              <label className="dataset-search">
                <Icon name="search" />
                <span className="sr-only">{tr('sourceDirectory.search')}</span>
                <input type="search" placeholder={tr('sourceDirectory.search')} value={query} onChange={e => setQuery(e.target.value)} />
              </label>
              <p><Icon name="clock" />{tr('about.dataAsOf', { date: sourceDate(bundle.meta.dataAsOf, lang) })}</p>
            </div>
            <p className="dataset-result-count" role="status">{tr('sourceDirectory.datasetCount', { n: rows.length })}</p>
            {rows.length > 0 ? (
              <ul className="dataset-list">
                {rows.map(({ file, title }) => (
                  <DatasetRow key={file.name} file={file} title={title} expanded={!!term} />
                ))}
              </ul>
            ) : (
              <div className="dataset-empty">
                <p>{tr('sourceDirectory.empty')}</p>
                <button type="button" onClick={() => { setQuery(''); setFilter('all') }}>{tr('sourceDirectory.reset')}</button>
              </div>
            )}
          </section>
        )}
      </main>
    </AppShell>
  )
}
