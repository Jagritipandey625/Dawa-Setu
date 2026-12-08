import { useEffect, useMemo, useState } from 'react'
import { makeOutlookOf } from '../core/stockScore'
import type { CompositionKey, Outlet, StockRow } from '../core/types'
import {
  cacheRemoteRows,
  counterStock,
  fetchCounterTaps,
  flushCounterTaps,
  pendingTaps,
  recordCounterTap,
  undoCounterTap,
  type FlushResult,
} from '../data/counterTaps'
import { AppShell, BigButton, Card, DemoRibbon, DemoTag, Footer, StockBadge, UndoToast, compositionText, useT } from '../ui'
import { useBundle } from './useBundle'

/**
 * S10 demo counter mode (#33, PLAN §4.3 S10). The pharmacist picks their counter, then taps "In stock" / "Out" per
 * medicine. Each tap is saved on this phone at once (VERIFIED for 12 h, always tagged Demo) and sent to
 * /api/stock/tap; offline it waits and is sent later. The patient phone sees it after "Refresh stock".
 *
 * The PIN is a demo PIN that stops random writes; it is kept for this browser tab only (sessionStorage), never in
 * localStorage. Labelled "Demo counter mode" everywhere. Nothing about the pharmacist is stored.
 */

const PIN_KEY = 'ds.counterPin'
const OUTLET_KEY = 'ds.counterOutlet'
const MAX_ROWS = 60
// Demo path first: Balrampur Hospital and its on-campus Kendra, then the nearby Kendra (data/demo/demo_cases.json).
const DEMO_FIRST = ['govt_osm_way_212503396', 'ja_PMBJK03980', 'ja_PMBJK05300']

const session = (): Storage | null => (typeof sessionStorage === 'undefined' ? null : sessionStorage)
const local = (): Storage | null => (typeof localStorage === 'undefined' ? null : localStorage)

interface Toast {
  outletId: string
  key: CompositionKey
  status: StockRow['status']
}

export default function S10Counter() {
  const tr = useT()
  const { bundle, error } = useBundle()
  const [pin, setPin] = useState(() => session()?.getItem(PIN_KEY) ?? '')
  const [pinDraft, setPinDraft] = useState('')
  const [outletId, setOutletId] = useState(() => session()?.getItem(OUTLET_KEY) ?? '')
  const [query, setQuery] = useState('')
  // One clock per change: every tap / undo / refresh sets a new one, so badges and ages recompute together.
  const [now, setNow] = useState(() => new Date())
  const [toast, setToast] = useState<Toast | null>(null)
  const [sync, setSync] = useState<FlushResult | null>(null)

  const outlet: Outlet | undefined = bundle && outletId ? bundle.outletById.get(outletId) : undefined

  const outlets = useMemo(() => {
    if (!bundle) return { govt: [] as Outlet[], ja: [] as Outlet[] }
    const order = (o: Outlet) => (DEMO_FIRST.includes(o.id) ? DEMO_FIRST.indexOf(o.id) : 99)
    const sort = (a: Outlet, b: Outlet) => order(a) - order(b) || a.name.localeCompare(b.name)
    return {
      govt: bundle.outlets.filter((o) => o.kind === 'govt').sort(sort),
      ja: bundle.outlets.filter((o) => o.kind === 'ja').sort(sort),
    }
  }, [bundle])

  // Send anything still queued whenever we have a PIN and come online.
  useEffect(() => {
    const store = local()
    if (!pin || !store) return
    const flush = () => void flushCounterTaps(store, pin).then(onFlushed)
    flush()
    window.addEventListener('online', flush)
    return () => window.removeEventListener('online', flush)
    // eslint-disable-next-line react-hooks/exhaustive-deps -- onFlushed only sets state
  }, [pin])

  function onFlushed(r: FlushResult) {
    setSync(r)
    if (r.error === 'bad_pin') {
      session()?.removeItem(PIN_KEY)
      setPin('')
    }
  }

  const medicines = useMemo(() => {
    if (!bundle || !outlet) return { rows: [], total: 0 }
    const store = local()
    const counter = store ? counterStock(store) : []
    const stock = [...bundle.stock, ...counter]
    const outlookOf = makeOutlookOf({ stock, now })
    const keys = [...new Set(stock.filter((r) => r.outletId === outlet.id).map((r) => r.key))]
    const q = query.trim().toLowerCase()
    const all = keys
      .map((key) => {
        const products = bundle.byKey.get(key) ?? []
        const first = products[0]
        const name = products.find((p) => p.kind === 'ja')?.name ?? first?.name ?? key
        const generic = first ? compositionText(first.components, first.dosageForm, first.releaseType) : key
        const latest = counter.find((r) => r.outletId === outlet.id && r.key === key)
        return { key, name, generic, outlook: outlookOf(outlet.id, key), demo: latest?.dataSource !== 'live_sheet' }
      })
      .filter((m) => !q || m.name.toLowerCase().includes(q) || m.generic.toLowerCase().includes(q))
      .sort((a, b) => a.name.localeCompare(b.name))
    return { rows: all.slice(0, MAX_ROWS), total: all.length }
  }, [bundle, outlet, query, now])

  function savePin() {
    const p = pinDraft.trim()
    if (!p) return
    session()?.setItem(PIN_KEY, p)
    setPin(p)
    setPinDraft('')
  }

  function pickOutlet(id: string) {
    session()?.setItem(OUTLET_KEY, id)
    setOutletId(id)
    setQuery('')
  }

  function tap(key: CompositionKey, status: StockRow['status']) {
    const store = local()
    if (!store || !outlet) return
    recordCounterTap(store, { outletId: outlet.id, key, status, now: new Date() })
    setToast({ outletId: outlet.id, key, status })
    setNow(new Date())
    void flushCounterTaps(store, pin).then(onFlushed)
  }

  function undo() {
    const store = local()
    if (store && toast) undoCounterTap(store, toast.outletId, toast.key)
    setToast(null)
    setNow(new Date())
  }

  async function refresh() {
    const rows = await fetchCounterTaps()
    const store = local()
    if (rows && store) cacheRemoteRows(store, rows)
    setNow(new Date())
  }

  const pending = local() ? pendingTaps(local()!).length : 0

  return (
    <AppShell>
      <DemoRibbon />
      <main className="flex flex-1 flex-col gap-4 p-4">
        <header className="flex flex-col gap-1">
          <h1 className="flex items-center gap-2 text-2xl font-bold">
            {tr('counter.title')} <DemoTag />
          </h1>
          <p className="text-base text-grey">{tr('counter.subtitle')}</p>
        </header>

        {error ? <p className="text-base text-red">{tr('common.dataError')}</p> : null}

        {!pin ? (
          <Card className="flex flex-col gap-3">
            <label className="flex flex-col gap-2 text-base font-semibold">
              {tr('counter.pin')}
              <input
                className="min-h-12 rounded-xl border-2 border-grey-tint bg-white px-4 text-base"
                type="password"
                inputMode="numeric"
                autoComplete="off"
                value={pinDraft}
                onChange={(e) => setPinDraft(e.target.value)}
                onKeyDown={(e) => e.key === 'Enter' && savePin()}
              />
            </label>
            <p className="text-sm text-grey">{tr('counter.pinHint')}</p>
            {sync?.error === 'bad_pin' ? <p className="text-base text-red" role="alert">{tr('counter.badPin')}</p> : null}
            <BigButton onClick={savePin} disabled={!pinDraft.trim()}>
              {tr('common.continue')}
            </BigButton>
          </Card>
        ) : !outlet ? (
          <Card className="flex flex-col gap-3">
            <label className="flex flex-col gap-2 text-base font-semibold">
              {tr('counter.pickOutlet')}
              <select
                className="min-h-12 rounded-xl border-2 border-grey-tint bg-white px-3 text-base"
                value=""
                onChange={(e) => e.target.value && pickOutlet(e.target.value)}
                disabled={!bundle}
              >
                <option value="">{bundle ? '—' : tr('common.loading')}</option>
                <optgroup label={tr('counter.govt')}>
                  {outlets.govt.map((o) => (
                    <option key={o.id} value={o.id}>
                      {o.nameHi ?? o.name}
                      {o.level ? ` (${o.level})` : ''}
                    </option>
                  ))}
                </optgroup>
                <optgroup label={tr('counter.ja')}>
                  {outlets.ja.map((o) => (
                    <option key={o.id} value={o.id}>
                      {o.nameHi ?? o.name}
                    </option>
                  ))}
                </optgroup>
              </select>
            </label>
          </Card>
        ) : (
          <>
            <Card className="flex flex-col gap-2">
              <p className="text-lg font-bold">{outlet.nameHi ?? outlet.name}</p>
              <div className="flex flex-wrap gap-2">
                <BigButton variant="secondary" onClick={() => pickOutlet('')}>
                  {tr('counter.changeOutlet')}
                </BigButton>
                <BigButton variant="secondary" icon="refresh" onClick={refresh}>
                  {tr('stock.refresh')}
                </BigButton>
              </div>
            </Card>

            <p className="text-sm text-grey" role="status">
              {pending > 0
                ? sync?.error === 'unavailable'
                  ? tr('counter.unavailable')
                  : tr('counter.pending', { n: pending })
                : sync && sync.sent > 0
                  ? tr('counter.sent')
                  : ''}
            </p>

            <input
              className="min-h-12 w-full rounded-xl border-2 border-grey-tint bg-white px-4 text-base"
              placeholder={tr('counter.search')}
              aria-label={tr('counter.search')}
              value={query}
              onChange={(e) => setQuery(e.target.value)}
            />
            {medicines.total > MAX_ROWS ? (
              <p className="text-sm text-grey">{tr('counter.showing', { n: MAX_ROWS, total: medicines.total })}</p>
            ) : null}

            {medicines.rows.length === 0 ? (
              <p className="text-base text-grey">{tr('counter.noMedicines')}</p>
            ) : (
              <ul className="flex flex-col gap-3">
                {medicines.rows.map((m) => (
                  <li key={m.key}>
                    <Card className="flex flex-col gap-2">
                      <span className="text-base font-semibold">{m.name}</span>
                      <span className="text-sm text-grey">{m.generic}</span>
                      <StockBadge
                        confidence={m.outlook.confidence}
                        outlook={m.outlook}
                        lastUpdatedAt={m.outlook.newest?.ts ?? null}
                        source={m.outlook.newest?.source}
                        now={now}
                        demo={m.demo}
                      />
                      <div className="grid grid-cols-2 gap-2">
                        <BigButton icon="check" onClick={() => tap(m.key, 'in_stock')}>
                          {tr('counter.inStock')}
                        </BigButton>
                        <BigButton variant="danger" icon="cross" onClick={() => tap(m.key, 'out_of_stock')}>
                          {tr('counter.out')}
                        </BigButton>
                      </div>
                    </Card>
                  </li>
                ))}
              </ul>
            )}
          </>
        )}

        {toast ? (
          <UndoToast
            message={tr('counter.saved', { status: tr(toast.status === 'in_stock' ? 'counter.inStock' : 'counter.out') })}
            onUndo={undo}
          />
        ) : null}
      </main>
      <Footer />
    </AppShell>
  )
}
