// Browser client for /api/ocr (issue #23; used by S2 #24 and the strip check #45). Owner: Manoj.
// 8 s timeout (DECISIONS D10; the server's budget is 7.5 s); any failure -> { ok: false } and the UI goes to type-ahead / manual entry. The photo is sent once and
// never stored (not in localStorage, not in the store).

import { sanitizeRxLines, sanitizeStrip, type OcrLine, type OcrMode, type StripRead } from '@/core/ocrResult'

export const CLIENT_TIMEOUT_MS = 8000
export const OCR_ENDPOINT = '/api/ocr'

export type OcrFailure = 'offline' | 'timeout' | 'unavailable' | 'too_large' | 'error'
export type OcrResult<T> = { ok: true; value: T } | { ok: false; reason: OcrFailure }

interface Options {
  fetchImpl?: typeof fetch
  timeoutMs?: number
  /** navigator.onLine by default; injectable for tests. */
  online?: boolean
}

async function call(mode: OcrMode, imageBase64: string, opts: Options): Promise<OcrResult<unknown>> {
  const online = opts.online ?? (typeof navigator === 'undefined' ? true : navigator.onLine)
  if (!online) return { ok: false, reason: 'offline' }
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), opts.timeoutMs ?? CLIENT_TIMEOUT_MS)
  try {
    const res = await (opts.fetchImpl ?? fetch)(OCR_ENDPOINT, {
      method: 'POST',
      signal: controller.signal,
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ imageBase64, mode }),
    })
    if (res.status === 503) return { ok: false, reason: 'unavailable' }
    if (res.status === 413) return { ok: false, reason: 'too_large' }
    if (res.status === 504) return { ok: false, reason: 'timeout' }
    if (!res.ok) return { ok: false, reason: 'error' }
    return { ok: true, value: await res.json() }
  } catch (e) {
    return { ok: false, reason: (e as { name?: string })?.name === 'AbortError' ? 'timeout' : 'error' }
  } finally {
    clearTimeout(timer)
  }
}

/** Prescription photo -> lines as read. An empty list counts as a failure (nothing to match). */
export async function readPrescription(imageBase64: string, opts: Options = {}): Promise<OcrResult<OcrLine[]>> {
  const r = await call('rx', imageBase64, opts)
  if (!r.ok) return r
  const lines = sanitizeRxLines(r.value)
  return lines.length ? { ok: true, value: lines } : { ok: false, reason: 'error' }
}

/** Strip photo -> printed fields (each nullable). */
export async function readStrip(imageBase64: string, opts: Options = {}): Promise<OcrResult<StripRead>> {
  const r = await call('strip', imageBase64, opts)
  return r.ok ? { ok: true, value: sanitizeStrip(r.value) } : r
}
