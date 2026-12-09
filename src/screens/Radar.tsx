import { useCallback, useEffect, useMemo, useState } from 'react'
import { aggregate, type SignalCount } from '../core/signals'
import { cachedSignalCounts, fetchSignalCounts, unsyncedSignals } from '../data/signalsSync'
import type { FacilityLevel, PatientSignal } from '../core/types'
import { AppShell, ScreenHeading, BigButton, Card, DemoTag, Icon, agoLabel, compositionText, useLang, useT } from '../ui'
import { useBundle } from './useBundle'
import './informationPages.css'

/** The department radar combines generated history, anonymous reports and this device's unsent taps. */

const LEVELS: FacilityLevel[] = ['PHC', 'CHC', 'DH', 'MC']
const WINDOW_DAYS = 7
const POLL_MS = 60_000

/** This phone's taps not yet on the server; synced ones arrive inside the remote counts (no double count). */
function unsentSignals(): PatientSignal[] {
  if (typeof localStorage === 'undefined') return []
  return unsyncedSignals(localStorage)
}

interface Live {
  counts: SignalCount[]
  fetchedAt: string | null
  offline: boolean
}

/**
 * Remote 7-day counts from every phone (`/api/signal`, KV): the saved copy at once, then a fetch now and every
 * minute — only while this screen is open and visible. Each fetch lists KV keys, and Cloudflare's free tier allows
 * 1,000 list reads a day.
 */
function useLiveCounts(): [Live, () => void] {
  const [live, setLive] = useState<Live>(() => {
    const saved = typeof localStorage === 'undefined' ? null : cachedSignalCounts(localStorage, WINDOW_DAYS)
    return { counts: saved?.counts ?? [], fetchedAt: saved?.fetchedAt ?? null, offline: false }
  })

  const refresh = useCallback(() => {
    if (typeof localStorage === 'undefined') return
    void fetchSignalCounts(localStorage, { days: WINDOW_DAYS }).then((counts) => {
      setLive((prev) =>
        counts ? { counts, fetchedAt: new Date().toISOString(), offline: false } : { ...prev, offline: true },
      )
    })
  }, [])

  useEffect(() => {
    let timer: ReturnType<typeof setInterval> | null = null
    const start = () => {
      if (timer || document.visibilityState !== 'visible') return
      refresh()
      timer = setInterval(refresh, POLL_MS)
    }
    const stop = () => {
      if (timer) clearInterval(timer)
      timer = null
    }
    const onVisibility = () => (document.visibilityState === 'visible' ? start() : stop())
    start()
    document.addEventListener('visibilitychange', onVisibility)
    return () => {
      stop()
      document.removeEventListener('visibilitychange', onVisibility)
    }
  }, [refresh])

  return [live, refresh]
}

export default function Radar() {
  const tr = useT()
  const lang = useLang()
  const { bundle } = useBundle()
  const [level, setLevel] = useState<FacilityLevel | 'all'>('all')
  const [query, setQuery] = useState('')
  const [live, refresh] = useLiveCounts()
  // Re-anchor "now" whenever live counts arrive, so the window and "last seen" stay current.
  const now = useMemo(() => new Date(live.fetchedAt ?? Date.now()), [live.fetchedAt])

  const reports = useMemo(() => {
    if (!bundle) return []
    const local = unsentSignals()
    const id = (r: SignalCount) => `${r.facilityId}|${r.key}`
    const current = aggregate(bundle.radarSeed, local, live.counts, now, WINDOW_DAYS)
    // Previous 7 days for the trend = 14-day minus 7-day, from the history and this phone. Live taps are all
    // from this week, so leaving them out of the previous window is exact and saves a second KV read.
    const recent = new Map(aggregate(bundle.radarSeed, local, [], now, WINDOW_DAYS).map((r) => [id(r), r.notGiven]))
    const previous = new Map(
      aggregate(bundle.radarSeed, local, [], now, WINDOW_DAYS * 2).map((r) => [id(r), r.notGiven - (recent.get(id(r)) ?? 0)]),
    )

    return current.map((row) => {
      const product = bundle.byKey.get(row.key)?.[0]
      const medicine = product ? compositionText(product.components, product.dosageForm, product.releaseType) : row.key
      const facility = bundle.outletById.get(row.facilityId)
      return { row, trend: row.notGiven - (previous.get(id(row)) ?? 0), medicine, facility }
    })
  }, [bundle, now, live.counts])

  const term = query.trim().toLocaleLowerCase()
  const rows = reports.filter(({ medicine, facility }) =>
    (level === 'all' || facility?.level === level) &&
    (!term || [medicine, facility?.name, facility?.nameHi].some((value) => value?.toLocaleLowerCase().includes(term))),
  ).slice(0, 10)
  const liveAgoLabel = agoLabel(live.fetchedAt, now)
  const liveAgo = liveAgoLabel ? tr(liveAgoLabel.key, liveAgoLabel.params) : ''
  const max = rows.reduce((m, r) => Math.max(m, r.row.notGiven), 0) || 1

  function trendText(trend: number): string {
    if (trend > 0) return tr('radar.trendUp', { n: trend })
    if (trend < 0) return tr('radar.trendDown', { n: Math.abs(trend) })
    return tr('radar.trendFlat')
  }

  return (
    <AppShell wide>
      <main className="mx-auto flex w-full max-w-5xl flex-1 flex-col gap-4 p-4">
        <ScreenHeading icon="radar" title={tr('radar.title')}>
          <p className="text-base text-grey">{tr('radar.subtitle')}</p>
        </ScreenHeading>
        <section className="report-panel" aria-label={tr('radar.title')}>
          <div className="report-tools">
            <label className="report-search">
              <span>{tr('radar.search')}</span>
              <span className="search-field">
                <Icon name="search" />
                <input type="search" value={query} onChange={(event) => setQuery(event.target.value)} />
              </span>
            </label>
            <label className="report-filter">
              <span>{tr('radar.facilityLevel')}</span>
              <select value={level} onChange={(e) => setLevel(e.target.value as FacilityLevel | 'all')}>
                {(['all', ...LEVELS] as const).map((l) => (
                  <option key={l} value={l}>{l === 'all' ? tr('radar.allLevels') : tr(`level.${l}`)}</option>
                ))}
              </select>
            </label>
          </div>
          <div className="report-sync">
            <p role="status" className="text-base">
              {live.offline
                ? tr('radar.offline')
                : live.fetchedAt
                  ? tr('radar.liveUpdated', { ago: liveAgo })
                  : tr('common.loading')}
            </p>
            <BigButton variant="secondary" icon="refresh" full={false} onClick={refresh}>
              {tr('radar.refresh')}
            </BigButton>
          </div>

          {rows.length === 0 ? (
            <p className="report-empty">{tr(!bundle ? 'common.loading' : term || level !== 'all' ? 'radar.noMatch' : 'radar.empty')}</p>
          ) : (
            <>
              <div className="report-columns" aria-hidden="true">
                <span>{tr('radar.medicineFacility')}</span>
                <span>{tr('radar.reports')}</span>
                <span>{tr('radar.trend')}</span>
              </div>
              <ul>
                {rows.map(({ row, trend, medicine, facility }) => {
                  const facilityName = lang === 'hi' ? facility?.nameHi ?? facility?.name : facility?.name
                  const ago = agoLabel(row.last, now)
                  return (
                    <li className="report-row" key={`${row.facilityId}-${row.key}`}>
                      <div className="report-identity">
                        <h2>{medicine}</h2>
                        <p><Icon name="hospital" />{facilityName ?? row.facilityId}</p>
                      </div>
                      <div className="report-count">
                        <div className="flex flex-wrap items-center gap-2">
                          <strong>{tr('radar.notGiven', { n: row.notGiven })}</strong>
                          <DemoTag />
                        </div>
                        <div className="report-meter" aria-hidden="true">
                          <div
                            style={{ width: `${Math.round((row.notGiven / max) * 100)}%` }}
                          />
                        </div>
                      </div>
                      <div className="report-trend">
                        <p className={`trend-label ${trend > 0 ? 'trend-rising' : trend < 0 ? 'trend-falling' : ''}`}>
                          <Icon name="arrow" />{trendText(trend)}
                        </p>
                        {ago && <p className="report-age"><Icon name="clock" />{tr('radar.lastSeen', { ago: tr(ago.key, ago.params) })}</p>}
                      </div>
                    </li>
                  )
                })}
              </ul>
            </>
          )}
        </section>

        <Card className="radar-note flex items-start gap-2">
          <Icon name="info" className="mt-1 shrink-0 text-lg text-navy" />
          <p className="text-base">{tr('radar.whyItMatters')}</p>
        </Card>
      </main>
    </AppShell>
  )
}
