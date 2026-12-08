import { describe, expect, it, vi } from 'vitest'
import { DEFAULT_MODEL, handleOcr, MAX_IMAGE_BYTES, PROMPTS, thinkingFromEnv, timeoutFromEnv } from './ocr'

const KEY = 'test-key-not-real'
const IMG = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg=='
const req = (body: unknown, init: RequestInit = {}) =>
  new Request('https://app.test/api/ocr', { method: 'POST', body: typeof body === 'string' ? body : JSON.stringify(body), ...init })
const gemini = (text: string, status = 200) =>
  vi.fn(async () => new Response(JSON.stringify({ candidates: [{ content: { parts: [{ text }] } }] }), { status }))

describe('POST /api/ocr (#23, PLAN §7.3)', () => {
  it('without a key: 503 at once, before reading the body or calling Gemini', async () => {
    const f = vi.fn()
    const res = await handleOcr(req({ imageBase64: IMG, mode: 'rx' }), {}, f)
    expect(res.status).toBe(503)
    expect(await res.json()).toEqual({ error: 'ocr_unavailable' })
    expect(f).not.toHaveBeenCalled()
  })

  it('rx: sends the PLAN prompt with temperature 0 + JSON mode, key only in the header; returns clean lines', async () => {
    const f = gemini(JSON.stringify({ lines: [{ text: ' Tab Glycomet 5OO SR ', strength: '500', form: 'tablet' }, { text: '?', strength: null, form: null }, { text: '' }] }))
    const res = await handleOcr(req({ imageBase64: `data:image/jpeg;base64,${IMG}`, mode: 'rx' }), { GEMINI_API_KEY: KEY, GEMINI_MODEL: 'gemini-x' }, f)
    expect(res.status).toBe(200)
    expect(res.headers.get('cache-control')).toBe('no-store')
    expect(await res.json()).toEqual({ lines: [{ text: 'Tab Glycomet 5OO SR', strength: '500', form: 'tablet' }, { text: '?', strength: null, form: null }] })
    const [url, init] = f.mock.calls[0] as unknown as [string, RequestInit]
    expect(url).toBe('https://generativelanguage.googleapis.com/v1beta/models/gemini-x:generateContent')
    expect(url).not.toContain(KEY)
    expect((init.headers as Record<string, string>)['x-goog-api-key']).toBe(KEY)
    const sent = JSON.parse(init.body as string)
    expect(sent.generationConfig).toMatchObject({ temperature: 0, responseMimeType: 'application/json' })
    expect(sent.contents[0].parts[0].text).toBe(PROMPTS.rx)
    expect(sent.contents[0].parts[1].inline_data).toEqual({ mime_type: 'image/jpeg', data: IMG })
    expect(PROMPTS.rx).toContain('Do not guess')
    expect(PROMPTS.rx).toContain('Do not add dosage advice')
  })

  it('strip: returns the five printed fields, null when unreadable; prompt never judges quality', async () => {
    const f = gemini('```json\n{"product":"Kesarvit 500","batchNo":"KF2311","manufacturer":null,"mfgDate":"N/A","expDate":"10/2027"}\n```')
    const res = await handleOcr(req({ imageBase64: IMG, mode: 'strip' }), { GEMINI_API_KEY: KEY }, f)
    expect(await res.json()).toEqual({ product: 'Kesarvit 500', batchNo: 'KF2311', manufacturer: null, mfgDate: null, expDate: '10/2027' })
    expect(PROMPTS.strip).toContain('Do not judge quality or authenticity')
    expect((f.mock.calls[0] as unknown as [string])[0]).toContain(DEFAULT_MODEL)
  })

  it('400 for a bad body, a bad mode or non-base64 image; 405 for GET', async () => {
    const env = { GEMINI_API_KEY: KEY }
    const f = vi.fn()
    expect((await handleOcr(req('not json'), env, f)).status).toBe(400)
    expect((await handleOcr(req({ imageBase64: IMG, mode: 'pdf' }), env, f)).status).toBe(400)
    expect((await handleOcr(req({ imageBase64: 'not base64!', mode: 'rx' }), env, f)).status).toBe(400)
    expect((await handleOcr(req({ mode: 'rx' }), env, f)).status).toBe(400)
    expect((await handleOcr(new Request('https://app.test/api/ocr'), env, f)).status).toBe(405)
    expect(f).not.toHaveBeenCalled()
  })

  it('413 for an image over 2 MB (declared or actual)', async () => {
    const env = { GEMINI_API_KEY: KEY }
    const big = 'A'.repeat(Math.ceil((MAX_IMAGE_BYTES * 4) / 3) + 8)
    expect((await handleOcr(req({ imageBase64: big, mode: 'rx' }), env, vi.fn())).status).toBe(413)
    const declared = req({ imageBase64: IMG, mode: 'rx' }, { headers: { 'content-length': String(10 * 1024 * 1024) } })
    expect((await handleOcr(declared, env, vi.fn())).status).toBe(413)
  })

  it('504 when Gemini is slower than the timeout; 502 for upstream errors and unreadable output', async () => {
    const env = { GEMINI_API_KEY: KEY }
    const slow = vi.fn((_u: string, init?: RequestInit) => new Promise<Response>((_, reject) => init?.signal?.addEventListener('abort', () => reject(Object.assign(new Error('aborted'), { name: 'AbortError' })))))
    const t = Date.now()
    expect((await handleOcr(req({ imageBase64: IMG }), env, slow as unknown as typeof fetch, 50)).status).toBe(504)
    expect(Date.now() - t).toBeLessThan(1000)
    expect((await handleOcr(req({ imageBase64: IMG }), env, gemini('{}', 429))).status).toBe(502)
    expect((await handleOcr(req({ imageBase64: IMG }), env, vi.fn(async () => { throw new TypeError('network') }))).status).toBe(502)
    const bad = await handleOcr(req({ imageBase64: IMG }), env, gemini('this is not json'))
    expect(bad.status).toBe(502)
    expect(await bad.json()).toEqual({ error: 'unreadable_output' })
  })

  it('never logs the image or the key', async () => {
    const spies = (['log', 'info', 'warn', 'error', 'debug'] as const).map((m) => vi.spyOn(console, m))
    await handleOcr(req({ imageBase64: IMG, mode: 'rx' }), { GEMINI_API_KEY: KEY }, gemini('oops'))
    await handleOcr(req({ imageBase64: IMG, mode: 'rx' }), { GEMINI_API_KEY: KEY }, gemini('{"lines":[]}'))
    for (const s of spies) expect(s).not.toHaveBeenCalled()
    spies.forEach((s) => s.mockRestore())
  })

  it('reads timeout and thinking from env, with safe bounds', () => {
    expect(timeoutFromEnv({}, 3500)).toBe(3500)
    expect(timeoutFromEnv({ GEMINI_TIMEOUT_MS: '2500' }, 3500)).toBe(2500)
    expect(timeoutFromEnv({ GEMINI_TIMEOUT_MS: '60000' }, 3500)).toBe(7500)
    expect(timeoutFromEnv({ GEMINI_TIMEOUT_MS: 'abc' }, 3500)).toBe(3500)
    expect(thinkingFromEnv({})).toBeUndefined()
    expect(thinkingFromEnv({ GEMINI_THINKING: 'Minimal' })).toEqual({ thinkingLevel: 'minimal' })
    expect(thinkingFromEnv({ GEMINI_THINKING: '0' })).toEqual({ thinkingBudget: 0 })
    expect(thinkingFromEnv({ GEMINI_THINKING: 'lots' })).toBeUndefined()
  })

  it('sends no thinkingConfig by default and reports upstream timing, never the upstream body', async () => {
    const f = vi.fn(async () => new Response('{"error":{"message":"secret detail"}}', { status: 400 }))
    const res = await handleOcr(req({ imageBase64: IMG, mode: 'rx' }), { GEMINI_API_KEY: KEY }, f)
    const sent = JSON.parse((f.mock.calls[0] as unknown as [string, RequestInit])[1].body as string)
    expect(sent.generationConfig.thinkingConfig).toBeUndefined()
    expect(res.status).toBe(502)
    expect(res.headers.get('x-upstream-status')).toBe('400')
    expect(res.headers.get('server-timing')).toMatch(/^upstream;dur=\d+$/)
    expect(await res.text()).not.toContain('secret detail')
  })

  it('retries once when Google is overloaded, never more, and never on a 400', async () => {
    const ok = () => new Response(JSON.stringify({ candidates: [{ content: { parts: [{ text: '{"lines":[{"text":"Tab X 5 mg"}]}' }] } }] }))
    const env = { GEMINI_API_KEY: KEY }
    const once = vi.fn().mockResolvedValueOnce(new Response('', { status: 503 })).mockResolvedValueOnce(ok())
    const r1 = await handleOcr(req({ imageBase64: IMG, mode: 'rx' }), env, once)
    expect(r1.status).toBe(200)
    expect(once).toHaveBeenCalledTimes(2)
    expect(r1.headers.get('x-upstream-attempts')).toBe('2')

    const always = vi.fn(async () => new Response('', { status: 429 }))
    expect((await handleOcr(req({ imageBase64: IMG, mode: 'rx' }), env, always)).status).toBe(502)
    expect(always).toHaveBeenCalledTimes(2)

    const bad = vi.fn(async () => new Response('', { status: 400 }))
    expect((await handleOcr(req({ imageBase64: IMG, mode: 'rx' }), env, bad)).status).toBe(502)
    expect(bad).toHaveBeenCalledTimes(1)
  })

  it('does not retry when too little of the budget is left', async () => {
    const slow503 = vi.fn(() => new Promise<Response>((r) => setTimeout(() => r(new Response('', { status: 503 })), 60)))
    const res = await handleOcr(req({ imageBase64: IMG, mode: 'rx' }), { GEMINI_API_KEY: KEY }, slow503, 1000)
    expect(res.status).toBe(502)
    expect(slow503).toHaveBeenCalledTimes(1)
  })
})
