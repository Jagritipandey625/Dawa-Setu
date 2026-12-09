import { useEffect, useRef, useState } from 'react'
import { checkStrip, stripMissing, type StripQuery } from '../core/stripCheck'
import type { NsqRecord, StripCheckResult } from '../core/types'
import { readStripPhoto } from '../data/stripRead'
import type { StringKey } from '../i18n/strings'
import { AppShell, ScreenHeading, BigButton, Card, DemoTag, Icon, SourceChip, useT } from '../ui'
import { useBundle } from './useBundle'
import './patientForms.css'

/**
 * S11 Check a strip (#44, PLAN §4.3). Product, batch and maker -> CDSCO "Not of Standard Quality" /
 * spurious / misbranded lists. Rules decide (src/core/stripCheck), the model only pre-fills the form.
 *
 * Copy rules (CLAUDE.md §2): never "safe", "genuine" or the f-word. A match is an amber pause, never red;
 * no match always says it is not a guarantee. Works offline from the bundled lists; only the photo needs
 * the network, and its failure falls back to typing.
 */

/** Our own synthetic strips (scripts/data/make_sample_strip_image.py), fictional makers only. */
const SAMPLE_STRIPS = [
  { src: '/demo/sample-strip.jpg', label: 's11.sampleA' },
  { src: '/demo/sample-strip-b.jpg', label: 's11.sampleB' },
] as const

const CATEGORY: Record<NsqRecord['category'], StringKey> = {
  NSQ: 'strip.cat.NSQ',
  spurious: 'strip.cat.spurious',
  misbranded: 'strip.cat.misbranded',
}

type Notice = 'readFailed' | 'batchUnreadable' | null

function Field({
  label,
  value,
  onChange,
  placeholder,
  upper = false,
}: {
  label: string
  value: string
  onChange: (v: string) => void
  placeholder?: string
  upper?: boolean
}) {
  return (
    <label className="flex flex-col gap-1">
      <span className="text-base font-semibold">{label}</span>
      <input
        className="min-h-12 w-full rounded-xl border-2 border-grey-tint bg-white px-4 text-lg"
        value={value}
        placeholder={placeholder}
        onChange={(e) => onChange(upper ? e.target.value.toUpperCase() : e.target.value)}
        autoCapitalize={upper ? 'characters' : 'sentences'}
        autoCorrect="off"
        spellCheck={false}
      />
    </label>
  )
}

function MatchCard({ row }: { row: NsqRecord }) {
  const tr = useT()
  return (
    <li className="flex flex-col gap-1 border-t border-amber pt-2">
      <p className="text-base font-bold">{row.product}</p>
      <p className="text-base">
        {row.batchNo} · {row.manufacturer}
      </p>
      {row.reason ? <p className="text-base">{tr('s11.reason', { reason: row.reason })}</p> : null}
      {row.lab ? <p className="text-base">{tr('s11.lab', { lab: row.lab })}</p> : null}
      {/* The chip already shows the Demo tag for a demo row; showing it once is enough. */}
      <p className="flex flex-wrap items-center gap-2">
        <SourceChip
          source={{
            id: `cdsco_${row.alertMonth}`,
            label: tr('s11.alertSource'),
            date: row.alertMonth,
            url: row.demo || row.sourceUrl === 'demo' ? undefined : row.sourceUrl,
            demo: row.demo,
          }}
        />
      </p>
    </li>
  )
}

export default function S11Strip() {
  const tr = useT()
  const { bundle } = useBundle()
  const [query, setQuery] = useState<Required<{ [K in keyof StripQuery]: string }>>({
    product: '',
    batchNo: '',
    manufacturer: '',
  })
  const [result, setResult] = useState<StripCheckResult | null>(null)
  const [reading, setReading] = useState(false)
  const [notice, setNotice] = useState<Notice>(null)
  const camera = useRef<HTMLInputElement>(null)
  /** Bumped when the patient leaves or starts again, so a late photo answer is ignored. */
  const run = useRef(0)
  useEffect(() => () => void (run.current += 1), [])

  const months = bundle?.nsq.months ?? []
  const missing = stripMissing(query)

  function update(field: keyof typeof query, value: string) {
    setQuery((q) => ({ ...q, [field]: value }))
    setResult(null)
  }

  async function readPhoto(photo: Blob) {
    const id = ++run.current
    setReading(true)
    setNotice(null)
    setResult(null)
    const read = await readStripPhoto(photo)
    if (id !== run.current) return
    setReading(false)
    if (!read.ok) {
      setNotice('readFailed')
      return
    }
    // The model only fills the form; the patient sees and can correct every field before checking.
    setQuery({ product: read.fields.product, batchNo: read.fields.batchNo, manufacturer: read.fields.manufacturer })
    setNotice(read.batchUnreadable ? 'batchUnreadable' : null)
  }

  function onPick(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0]
    e.target.value = '' // keep no reference to the photo
    if (file) void readPhoto(file)
  }

  async function readSample(src: string) {
    try {
      const res = await fetch(src)
      if (!res.ok) throw new Error('sample')
      await readPhoto(await res.blob())
    } catch {
      setReading(false)
      setNotice('readFailed')
    }
  }

  function check() {
    if (!bundle) return
    setResult(checkStrip(query, bundle.nsq))
  }

  function startAgain() {
    run.current += 1
    setQuery({ product: '', batchNo: '', manufacturer: '' })
    setResult(null)
    setNotice(null)
    setReading(false)
  }

  return (
    <AppShell>
      <main className="flex flex-1 flex-col gap-4 p-4">
        <ScreenHeading icon="scan" title={tr('s11.title')}>
          <p className="text-base text-grey">{tr('s11.intro')}</p>
          {months.length > 0 ? (
            <p className="mt-1 text-base font-semibold">{tr('s11.monthsChecked', { months: months.join(', ') })}</p>
          ) : null}
        </ScreenHeading>

        {reading ? (
          <div role="status" aria-live="polite" className="flex flex-col items-center gap-3 py-8">
            <span className="size-12 animate-spin rounded-full border-4 border-teal-tint border-t-teal" aria-hidden="true" />
            <p className="text-lg font-semibold">{tr('s11.reading')}</p>
          </div>
        ) : (
          <div className="strip-photo-tools">
            <BigButton icon="camera" onClick={() => camera.current?.click()}>
              {tr('s11.takePhoto')}
            </BigButton>
            <div className="strip-samples">
              {SAMPLE_STRIPS.map((s) => (
                <BigButton key={s.src} variant="secondary" onClick={() => void readSample(s.src)}>
                  <DemoTag /> {tr(s.label)}
                </BigButton>
              ))}
            </div>
            <p className="photo-privacy"><Icon name="info" />{tr('s11.photoNote')}</p>
            <input ref={camera} type="file" accept="image/*" capture="environment" className="hidden" onChange={onPick} />
          </div>
        )}

        {notice ? (
          <p role="status" className="rounded-xl border-2 border-amber bg-amber-tint p-3 text-base">
            {tr(notice === 'readFailed' ? 's11.readFailed' : 's11.batchUnreadable')}
          </p>
        ) : null}

        <Card className="flex flex-col gap-3">
          <h2 className="form-section-title"><Icon name="pill" />{tr('s11.details')}</h2>
          <Field label={tr('s11.product')} value={query.product} onChange={(v) => update('product', v)} />
          <Field
            label={tr('s11.batch')}
            value={query.batchNo}
            onChange={(v) => update('batchNo', v)}
            placeholder={tr('s11.batchExample')}
            upper
          />
          <Field label={tr('s11.maker')} value={query.manufacturer} onChange={(v) => update('manufacturer', v)} />
          {missing.length > 0 ? (
            <p className="text-base text-grey">
              {tr(missing.includes('batchNo') ? 's11.needBatch' : 'strip.needMore')}
            </p>
          ) : null}
          <BigButton icon="check" disabled={!bundle || missing.length > 0 || reading} onClick={check}>
            {tr('s11.check')}
          </BigButton>
        </Card>

        {result?.result === 'flagged' ? (
          // Amber pause, never red, never a verdict on the strip itself.
          <Card className="flex flex-col gap-2 border-2 border-amber bg-amber-tint">
            <p role="alert" className="flex items-start gap-2 text-lg font-bold">
              <Icon name="alert" className="mt-1 shrink-0" />
              <span>
                {tr('strip.flagged', {
                  category: tr(CATEGORY[result.matches[0]!.category]),
                  month: result.matches[0]!.alertMonth,
                })}
              </span>
            </p>
            <ul className="flex flex-col gap-2">
              {result.matches.map((row) => (
                <MatchCard key={`${row.alertMonth}-${row.batchNo}-${row.product}`} row={row} />
              ))}
            </ul>
          </Card>
        ) : null}

        {result?.result === 'no_match' ? (
          <Card className="flex items-start gap-2">
            <Icon name="info" className="mt-1 shrink-0 text-lg text-navy" />
            <p role="status" className="text-lg">
              {tr('strip.noMatch', { months: result.monthsChecked.join(', ') })}
            </p>
          </Card>
        ) : null}

        {result?.result === 'need_more' ? (
          <p role="status" className="text-base text-grey">
            {tr('strip.needMore')}
          </p>
        ) : null}

        <div className="mt-auto flex flex-col gap-2">
          {result ? (
            <BigButton variant="secondary" icon="refresh" onClick={startAgain}>
              {tr('s11.checkAnother')}
            </BigButton>
          ) : null}
          <BigButton
            variant="secondary"
            onClick={() => {
              run.current += 1
              window.location.hash = ''
            }}
          >
            {tr('common.back')}
          </BigButton>
        </div>
      </main>
    </AppShell>
  )
}
