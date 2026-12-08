import { describe, expect, it, vi } from 'vitest'
import { checkStrip } from '@/core/stripCheck'
import type { NsqRecord } from '@/core/types'
import { prefillFromStripRead, readStripPhoto } from './stripRead'

const ok = (body: unknown, status = 200) => vi.fn(async () => new Response(JSON.stringify(body), { status }))
const photo = new Blob(['not really a jpeg'], { type: 'image/jpeg' })
const compress = vi.fn(async () => 'QUJD')

const STRIP_A = {
  product: 'Paracetamol Tablets IP 500 mg',
  batchNo: 'KFP25B114',
  manufacturer: 'Kesarbagh Formulations Pvt. Ltd.',
  mfgDate: '02/2026',
  expDate: '01/2028',
}

describe('readStripPhoto (#45)', () => {
  it('compresses, posts mode "strip" once, and returns the pre-filled fields', async () => {
    const f = ok(STRIP_A)
    const r = await readStripPhoto(photo, { compress, fetchImpl: f, online: true })
    expect(r).toEqual({ ok: true, fields: STRIP_A, missing: [], batchUnreadable: false })
    expect(f).toHaveBeenCalledTimes(1)
    const [url, init] = f.mock.calls[0] as unknown as [string, RequestInit]
    expect(url).toBe('/api/ocr')
    expect(JSON.parse(init.body as string)).toEqual({ imageBase64: 'QUJD', mode: 'strip' })
  })

  it('an unreadable batch (small or embossed print) keeps the other fields and says so', async () => {
    const r = await readStripPhoto(photo, { compress, fetchImpl: ok({ ...STRIP_A, batchNo: null }), online: true })
    expect(r).toEqual({ ok: true, fields: { ...STRIP_A, batchNo: '' }, missing: ['batchNo'], batchUnreadable: true })
  })

  it('timeout, offline, server errors, garbage and a bad photo -> a reason, never a throw', async () => {
    const hang = vi.fn((_u: string, init?: RequestInit) => new Promise<Response>((_, reject) =>
      init?.signal?.addEventListener('abort', () => reject(Object.assign(new Error('a'), { name: 'AbortError' })))))
    expect(await readStripPhoto(photo, { compress, fetchImpl: hang as unknown as typeof fetch, timeoutMs: 20, online: true }))
      .toEqual({ ok: false, reason: 'timeout' })
    const never = vi.fn()
    expect(await readStripPhoto(photo, { compress, fetchImpl: never, online: false })).toEqual({ ok: false, reason: 'offline' })
    expect(never).not.toHaveBeenCalled()
    expect(await readStripPhoto(photo, { compress, fetchImpl: ok({ error: 'ocr_unavailable' }, 503), online: true }))
      .toEqual({ ok: false, reason: 'unavailable' })
    expect(await readStripPhoto(photo, { compress, fetchImpl: ok('garbage'), online: true })).toEqual({ ok: false, reason: 'nothing_read' })
    expect(await readStripPhoto(photo, { compress, fetchImpl: ok({ product: 'null', batchNo: ' ' }), online: true }))
      .toEqual({ ok: false, reason: 'nothing_read' })
    const broken = vi.fn(async () => { throw new Error('decode') })
    expect(await readStripPhoto(photo, { compress: broken, fetchImpl: never, online: true })).toEqual({ ok: false, reason: 'unreadable_photo' })
    expect(never).not.toHaveBeenCalled()
  })

  it('pre-filled fields go straight into checkStrip (S11 flow)', () => {
    const pre = prefillFromStripRead(STRIP_A)
    if (!pre.ok) throw new Error('expected ok')
    const row: NsqRecord = { ...STRIP_A, reason: 'Dissolution', lab: null, category: 'NSQ', alertMonth: '2026-10', sourceUrl: 'demo', demo: true }
    expect(checkStrip(pre.fields, { months: ['2026-10'], rows: [row] })).toMatchObject({ result: 'flagged', matches: [row] })
  })
})
