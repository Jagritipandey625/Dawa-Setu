import { describe, expect, it, vi } from 'vitest'
import { readPrescription, readStrip } from './ocr'

const ok = (body: unknown, status = 200) => vi.fn(async () => new Response(JSON.stringify(body), { status }))

describe('OCR client (#23, T14)', () => {
  it('returns clean lines from /api/ocr', async () => {
    const f = ok({ lines: [{ text: 'Glycomet 5OO SR', strength: null, form: null }] })
    expect(await readPrescription('AAAA', { fetchImpl: f, online: true })).toEqual({ ok: true, value: [{ text: 'Glycomet 5OO SR', strength: null, form: null }] })
    const [url, init] = f.mock.calls[0] as unknown as [string, RequestInit]
    expect(url).toBe('/api/ocr')
    expect(JSON.parse(init.body as string)).toEqual({ imageBase64: 'AAAA', mode: 'rx' })
  })

  it('offline: no request at all', async () => {
    const f = vi.fn()
    expect(await readPrescription('AAAA', { fetchImpl: f, online: false })).toEqual({ ok: false, reason: 'offline' })
    expect(f).not.toHaveBeenCalled()
  })

  it('T14: timeout, server errors, garbage and empty results never throw', async () => {
    const hang = vi.fn((_u: string, init?: RequestInit) => new Promise<Response>((_, reject) => init?.signal?.addEventListener('abort', () => reject(Object.assign(new Error('a'), { name: 'AbortError' })))))
    expect(await readPrescription('A', { fetchImpl: hang as unknown as typeof fetch, timeoutMs: 20, online: true })).toEqual({ ok: false, reason: 'timeout' })
    expect(await readPrescription('A', { fetchImpl: ok({ error: 'ocr_unavailable' }, 503), online: true })).toEqual({ ok: false, reason: 'unavailable' })
    expect(await readPrescription('A', { fetchImpl: ok({}, 413), online: true })).toEqual({ ok: false, reason: 'too_large' })
    expect(await readPrescription('A', { fetchImpl: ok({}, 504), online: true })).toEqual({ ok: false, reason: 'timeout' })
    expect(await readPrescription('A', { fetchImpl: ok({}, 502), online: true })).toEqual({ ok: false, reason: 'error' })
    expect(await readPrescription('A', { fetchImpl: ok({ lines: [] }), online: true })).toEqual({ ok: false, reason: 'error' })
    expect(await readPrescription('A', { fetchImpl: ok('garbage'), online: true })).toEqual({ ok: false, reason: 'error' })
    const notJson = vi.fn(async () => new Response('<html>', { status: 200 }))
    expect(await readPrescription('A', { fetchImpl: notJson, online: true })).toEqual({ ok: false, reason: 'error' })
    expect(await readPrescription('A', { fetchImpl: vi.fn(async () => { throw new TypeError('net') }), online: true })).toEqual({ ok: false, reason: 'error' })
  })

  it('strip mode returns the five fields', async () => {
    const f = ok({ product: 'Kesarvit 500', batchNo: 'KF2311', manufacturer: null, mfgDate: null, expDate: '10/2027' })
    expect(await readStrip('AAAA', { fetchImpl: f, online: true })).toEqual({ ok: true, value: { product: 'Kesarvit 500', batchNo: 'KF2311', manufacturer: null, mfgDate: null, expDate: '10/2027' } })
    expect(await readStrip('AAAA', { online: false })).toEqual({ ok: false, reason: 'offline' })
  })
})
