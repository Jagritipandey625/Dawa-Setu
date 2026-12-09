import { useCallback, useEffect, useMemo, useState } from 'react'
import { aggregate, type SignalCount } from '../core/signals'
import { cachedSignalCounts, fetchSignalCounts, unsyncedSignals } from '../data/signalsSync'
import type { FacilityLevel, PatientSignal } from '../core/types'
import { AppShell, BigButton, Card, DemoTag, Icon, agoLabel, compositionText, useT } from '../ui'
import { useBundle } from './useBundle'

/**
 * S9 department radar (#27). Every "Not given" tap is an anonymous signal; the radar is the first
 * prescribed-versus-given view the department has ever had.
 *
 * The history is generated demo data and this device's own taps — never presented as a live national
 * feed. The watermark is part of the page, not a dismissible banner.
 */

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
  const { bundle } = useBundle()
  const [level, setLevel] = useState<FacilityLevel | 'all'>('all')
  const [live, refresh] = useLiveCounts()
  // Re-anchor "now" whenever live counts arrive, so the window and "last seen" stay current.
  const now = useMemo(() => new Date(live.fetchedAt ?? Date.now()), [live.fetchedAt])

  const rows = useMemo(() => {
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

    return current
      .filter((row) => level === 'all' || bundle.outletById.get(row.facilityId)?.level === level)
      .map((row) => ({ row, trend: row.notGiven - (previous.get(id(row)) ?? 0) }))
      .slice(0, 10)
  }, [bundle, level, now, live.counts])

  const liveAgoLabel = agoLabel(live.fetchedAt, now)
  const liveAgo = liveAgoLabel ? tr(liveAgoLabel.key, liveAgoLabel.params) : ''

  const max = rows.reduce((m, r) => Math.max(m, r.row.notGiven), 0) || 1

  /** The department plans by composition, not brand: "Telmisartan 40 mg · tablet · IR". */
  function medicineName(row: SignalCount): string {
    const product = bundle?.byKey.get(row.key)?.[0]
    return product ? compositionText(product.components, product.dosageForm, product.releaseType) : row.key
  }

  function trendText(trend: number): string {
    if (trend > 0) return tr('radar.trendUp', { n: trend })
    if (trend < 0) return tr('radar.trendDown', { n: Math.abs(trend) })
    return tr('radar.trendFlat')
  }

  return (
    <AppShell wide>
      {/* Permanent, not dismissible: this is generated data (CLAUDE.md §2). */}
      <p className="flex items-center justify-center gap-2 bg-amber px-3 py-2 text-center text-sm font-bold text-navy">
        <Icon name="alert" className="shrink-0" />
        {tr('radar.watermark')}
      </p>

      <main className="mx-auto flex w-full max-w-5xl flex-1 flex-col gap-4 p-4">
        <header>
          <h1 className="text-2xl font-bold">{tr('radar.title')}</h1>
          <p className="text-base text-grey">{tr('radar.subtitle')}</p>
          <div className="mt-2 flex flex-wrap items-center gap-3">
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
        </header>

        <div className="flex flex-wrap gap-2">
          {(['all', ...LEVELS] as const).map((l) => (
            <button
              key={l}
              type="button"
              onClick={() => setLevel(l)}
              className={`min-h-12 rounded-xl border-2 px-4 text-base font-semibold ${
                level === l ? 'border-teal bg-teal text-white' : 'border-grey-tint bg-white text-navy'
              }`}
            >
              {l === 'all' ? tr('radar.allLevels') : tr(`level.${l}`)}
            </button>
          ))}
        </div>

        {rows.length === 0 ? (
          <p className="text-base text-grey">{tr('radar.empty')}</p>
        ) : (
          <ul className="flex flex-col gap-2">
            {rows.map(({ row, trend }) => {
              const facility = bundle?.outletById.get(row.facilityId)
              const ago = agoLabel(row.last, now)
              return (
                <li key={`${row.facilityId}-${row.key}`}>
                  <Card className="flex flex-col gap-2 sm:flex-row sm:items-center sm:gap-4">
                    <div className="sm:w-2/5">
                      <p className="text-base font-bold">{medicineName(row)}</p>
                      <p className="text-sm text-grey">{facility?.name ?? row.facilityId}</p>
                    </div>
                    <div className="flex-1">
                      {/* Plain CSS bar — no chart library. */}
                      <div className="h-5 w-full rounded bg-grey-tint">
                        <div
                          className="h-5 rounded bg-red"
                          style={{ width: `${Math.round((row.notGiven / max) * 100)}%` }}
                        />
                      </div>
                      <p className="mt-1 flex flex-wrap items-center gap-2 text-sm">
                        <span className="font-bold">{tr('radar.notGiven', { n: row.notGiven })}</span>
                        {ago ? <span className="text-grey">{tr('radar.lastSeen', { ago: tr(ago.key, ago.params) })}</span> : null}
                        <span className="text-grey">{trendText(trend)}</span>
                        <DemoTag />
                      </p>
                    </div>
                  </Card>
                </li>
              )
            })}
          </ul>
        )}

        <Card className="flex items-start gap-2">
          <Icon name="info" className="mt-1 shrink-0 text-lg text-navy" />
          <p className="text-base">{tr('radar.whyItMatters')}</p>
        </Card>
      </main>
    </AppShell>
  )
}
