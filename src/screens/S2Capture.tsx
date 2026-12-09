import { useEffect, useMemo, useRef, useState } from 'react'
import { buildNameIndex } from '../core/nameMatcher'
import { linesFromOcr } from '../core/rxFromOcr'
import { compressPhoto } from '../data/image'
import { readPrescription } from '../data/ocr'
import { useSession } from '../store'
import { AppShell, ScreenHeading, BigButton, DemoTag, Icon, useT } from '../ui'
import { setOcrNotice } from './ocrNotice'
import { useBundle } from './useBundle'
import './patientForms.css'

/** Our own synthetic slip (scripts/data/make_sample_rx_image.py): fictional clinic, no real patient. */
const SAMPLE_PHOTO = '/demo/sample-prescription.jpg'

/**
 * S2 Photo (#24, PLAN §4.3): camera or gallery -> JPEG <= 1600 px -> /api/ocr -> top-3 per line -> S3.
 * Any failure (offline, timeout, unreadable) -> S3 with type-ahead and "Couldn't read the photo".
 * The photo lives only in this function's memory; it is never stored.
 */
export default function S2Capture() {
  const tr = useT()
  const { bundle } = useBundle()
  const setStep = useSession((s) => s.setStep)
  const addRxLine = useSession((s) => s.addRxLine)
  const [reading, setReading] = useState(false)
  const camera = useRef<HTMLInputElement>(null)
  const gallery = useRef<HTMLInputElement>(null)
  /** Bumped when the patient leaves, so a late answer is ignored. */
  const run = useRef(0)
  useEffect(() => () => void (run.current += 1), [])

  const nameIndex = useMemo(() => (bundle ? buildNameIndex(bundle.products) : null), [bundle])

  async function readPhoto(file: Blob) {
    if (!nameIndex) return
    const id = ++run.current
    setReading(true)
    let photo: string | null = null
    try {
      photo = await compressPhoto(file)
    } catch {
      photo = null
    }
    const result = photo ? await readPrescription(photo) : null
    photo = null // drop the only reference to the image
    if (id !== run.current) return
    if (!result || !result.ok) {
      setOcrNotice({ kind: 'failed' })
    } else {
      const { lines, unreadable } = linesFromOcr(result.value, nameIndex)
      // Each line keeps its shortlist with nothing chosen: the patient taps the right one on S3 (human gate 1).
      for (const line of lines) addRxLine(line.rawText, line.candidates)
      setOcrNotice(lines.length === 0 ? { kind: 'failed' } : unreadable > 0 ? { kind: 'unreadable', n: unreadable } : null)
    }
    setReading(false)
    setStep('confirm')
  }

  function onPick(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0]
    e.target.value = '' // the same photo can be picked again; the input keeps no reference
    if (file) void readPhoto(file)
  }

  async function readSample() {
    try {
      const res = await fetch(SAMPLE_PHOTO)
      if (!res.ok) throw new Error('sample')
      await readPhoto(await res.blob())
    } catch {
      setOcrNotice({ kind: 'failed' })
      setStep('confirm')
    }
  }

  function leave(step: 'confirm' | 'home') {
    run.current += 1
    setReading(false)
    setStep(step)
  }

  return (
    <AppShell>
      <main className="flex flex-1 flex-col gap-4 p-4">
        <ScreenHeading icon="camera" title={tr('s2.title')} />

        {reading ? (
          <div role="status" aria-live="polite" className="flex flex-col items-center gap-3 py-10">
            <span className="size-12 animate-spin rounded-full border-4 border-teal-tint border-t-teal" aria-hidden="true" />
            <p className="text-lg font-semibold">{tr('s2.reading')}</p>
          </div>
        ) : (
          <div className="capture-panel">
            <div className="capture-prompt">
              <span className="capture-icon"><Icon name="scan" /></span>
              <p>{tr('s2.frame')}</p>
            </div>
            <BigButton icon="camera" disabled={!nameIndex} onClick={() => camera.current?.click()}>
              {tr('s1.takePhoto')}
            </BigButton>
            <BigButton variant="secondary" icon="document" disabled={!nameIndex} onClick={() => gallery.current?.click()}>
              {tr('s2.fromGallery')}
            </BigButton>
            <p className="photo-privacy"><Icon name="info" />{tr('s2.privacy')}</p>
          </div>
        )}

        {!reading && (
          <div className="sample-prescription">
            <img src={SAMPLE_PHOTO} alt="" width="76" height="62" />
            <BigButton variant="secondary" disabled={!nameIndex} onClick={() => void readSample()}>
              <DemoTag /> {tr('s2.useSample')}
            </BigButton>
          </div>
        )}

        <input ref={camera} type="file" accept="image/*" capture="environment" className="hidden" onChange={onPick} />
        <input ref={gallery} type="file" accept="image/*" className="hidden" onChange={onPick} />

        <div className="mt-auto flex flex-col gap-2">
          <BigButton variant="secondary" onClick={() => leave('confirm')}>
            {tr('s2.typeInstead')}
          </BigButton>
          <BigButton variant="secondary" onClick={() => leave('home')}>
            <Icon name="arrow" className="rotate-180" /> {tr('common.back')}
          </BigButton>
        </div>
      </main>
    </AppShell>
  )
}
