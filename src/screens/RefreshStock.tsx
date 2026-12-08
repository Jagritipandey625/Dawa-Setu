import { useState } from 'react'
import type { Product } from '../core/types'
import { cacheRemoteRows, fetchCounterTaps } from '../data/counterTaps'
import { refreshLiveStock } from '../data/liveStock'
import { fetchRemoteSignals, flushSignals } from '../data/signalsSync'
import { useSession } from '../store'
import { BigButton, useT } from '../ui'
import { buildPlan } from './plan'
import { useBundle } from './useBundle'

/**
 * "Refresh stock" on the plan (#33): pulls the demo counter taps from every phone (GET /api/stock/tap, 4 s timeout),
 * keeps them for offline use, and rebuilds the plan with them. Each line keeps its Got it / Not given status.
 * Offline or on any error the saved stock stays and the patient is told so. Never blocks the journey.
 */
export function RefreshStock() {
  const tr = useT()
  const { bundle } = useBundle()
  const facility = useSession((s) => s.facility)
  const setPlanLines = useSession((s) => s.setPlanLines)
  const setStockFetchedAt = useSession((s) => s.setStockFetchedAt)
  const [state, setState] = useState<'idle' | 'busy' | 'done' | 'failed'>('idle')

  async function refresh() {
    if (!bundle || state === 'busy') return
    setState('busy')
    // counter taps (GET /api/stock/tap) and outlet sheets (GET /api/stock), in parallel, 4 s each; both cache themselves
    const store = typeof localStorage !== 'undefined' ? localStorage : null
    // ...and patient taps (#41): send this phone's unsent taps, then fetch everyone's recent taps; both cache themselves.
    const signals = store ? flushSignals(store).then(() => fetchRemoteSignals(store)) : Promise.resolve(null)
    const [rows, sheets] = await Promise.all([fetchCounterTaps(), store ? refreshLiveStock(store) : Promise.resolve(null), signals])
    if (rows && store) cacheRemoteRows(store, rows)
    // Rebuild even when the fetch failed: this phone's own counter taps may be newer than the plan.
    const { rxLines, planLines } = useSession.getState()
    const lines = rxLines
      .filter((l): l is typeof l & { chosen: Product } => l.chosen !== null && planLines.some((p) => p.rxLineId === l.id))
      .map((l) => ({ id: l.id, chosen: l.chosen }))
    const status = new Map(planLines.map((p) => [p.rxLineId, p.status]))
    const now = new Date()
    setPlanLines(buildPlan(bundle, facility, lines, now).map((p) => ({ ...p, status: status.get(p.rxLineId) ?? p.status })))
    if (rows || sheets) setStockFetchedAt(now.toISOString())
    setState(rows || sheets ? 'done' : 'failed')
  }

  return (
    <div className="flex flex-col gap-1">
      <BigButton variant="secondary" icon="refresh" onClick={refresh} disabled={!bundle || state === 'busy'}>
        {state === 'busy' ? tr('common.loading') : tr('stock.refresh')}
      </BigButton>
      {state === 'done' ? <p className="text-sm text-grey" role="status">{tr('stock.refreshedNow')}</p> : null}
      {state === 'failed' ? <p className="text-sm text-grey" role="status">{tr('stock.refreshFailed')}</p> : null}
    </div>
  )
}
