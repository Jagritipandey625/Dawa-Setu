import { useMemo, useState } from 'react'
import { aggregate, readSignals, type SignalCount } from '../core/signals'
import type { FacilityLevel, PatientSignal } from '../core/types'
import { AppShell, Card, DemoTag, Icon, agoLabel, useT } from '../ui'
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

function localSignals(): PatientSignal[] {
  if (typeof localStorage === 'undefined') return []
  return readSignals(localStorage)
}

export default function Radar() {
  const tr = useT()
  const { bundle } = useBundle()
  const [level, setLevel] = useState<FacilityLevel | 'all'>('all')
  const now = useMemo(() => new Date(), [])

  const rows = useMemo(() => {
    if (!bundle) return []
    const local = localSignals()
    const current = aggregate(bundle.radarSeed, local, [], now, WINDOW_DAYS)
    // The 14-day window minus the last 7 gives the previous 7, for the trend.
    const fortnight = aggregate(bundle.radarSeed, local, [], now, WINDOW_DAYS * 2)
    const previous = new Map<string, number>()
    for (const row of fortnight) previous.set(`${row.facilityId}\u0000${row.key}`, row.notGiven)

    return current
      .filter((row) => {
        if (level === 'all') return true
        return bundle.outletById.get(row.facilityId)?.level === level
      })
      .map((row) => {
        const before = (previous.get(`${row.facilityId}\u0000${row.key}`) ?? row.notGiven) - row.notGiven
        return { row, trend: row.notGiven - before }
      })
      .slice(0, 10)
  }, [bundle, level, now])

  const max = rows.reduce((m, r) => Math.max(m, r.row.notGiven), 0) || 1

  function medicineName(row: SignalCount): string {
    const product = bundle?.byKey.get(row.key)?.[0]
    return product ? product.name : row.key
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
