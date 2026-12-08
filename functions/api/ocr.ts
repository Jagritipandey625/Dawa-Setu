// POST /api/ocr — Gemini OCR proxy (issue #23, docs/PLAN.md §7.3). Owner: Manoj.
//
// Body: { imageBase64: string (JPEG, <= 1600 px, <= 2 MB), mode: 'rx' | 'strip' }
// 200 rx:    { lines: [{ text, strength, form }] }          ('?' = illegible line)
// 200 strip: { product, batchNo, manufacturer, mfgDate, expDate }  (each nullable)
// Errors:    400 bad body · 405 not POST · 413 too large · 502 upstream / unreadable output · 503 no key · 504 timeout
//            -> the app goes to type-ahead / manual entry. The app works fully without this endpoint.
//
// Rules: the key comes only from env (Cloudflare secret / local .dev.vars) and never reaches the browser; the image
// is never logged or stored; temperature 0; JSON-only response; 7.5 s upstream budget with one retry on 429/500/503 (GEMINI_TIMEOUT_MS, DECISIONS D10). Only synthetic demo slips
// and mock strips are ever sent (never a real patient's prescription).

import { sanitizeRxLines, sanitizeStrip, type OcrMode } from '../../src/core/ocrResult'

export interface OcrEnv {
  GEMINI_API_KEY?: string
  /** A current Gemini Flash model id; default below. */
  GEMINI_MODEL?: string
  /** Upstream budget in ms (wrangler.toml [vars]); clamped to 1000-7500, default UPSTREAM_TIMEOUT_MS. */
  GEMINI_TIMEOUT_MS?: string
  /** Optional thinking setting: 'minimal' | 'low' | 'medium' | 'high' -> thinkingLevel; digits -> thinkingBudget; unset -> not
   *  sent (default). Only set it for a model that accepts it: the flash-lite model rejected both with 400 (2026-12-09). */
  GEMINI_THINKING?: string
}

// Measured live 2026-12-09: flash-lite read the demo slip in 1.1-1.8 s; gemini-flash-latest took > 9 s every time.
export const DEFAULT_MODEL = 'gemini-flash-lite-latest'
/** Total upstream budget, retry included (DECISIONS D10). The client waits 8 s (src/data/ocr.ts). */
export const UPSTREAM_TIMEOUT_MS = 7500
/** A retry starts only if at least this much of the budget is left. */
export const MIN_RETRY_MS = 2500
/** Google's "overloaded / rate limited" answers: worth exactly one retry. */
const RETRYABLE = new Set([429, 500, 503])
/** 2 MB of image = about 2.67 MB of base64 text. */
export const MAX_IMAGE_BYTES = 2 * 1024 * 1024
const MAX_BODY_CHARS = Math.ceil((MAX_IMAGE_BYTES * 4) / 3) + 1024

export const PROMPTS: Record<OcrMode, string> = {
  rx:
    'You read Indian medical prescriptions. Return JSON only: {"lines":[{"text","strength","form"}]}. ' +
    'Copy each medicine line exactly as written. Do not guess. If a line is illegible return text "?". ' +
    'Do not add dosage advice.',
  strip:
    'Read the printed text on this medicine strip. Return JSON only: ' +
    '{"product","batchNo","manufacturer","mfgDate","expDate"}. Copy exactly; return null for anything you cannot ' +
    'read. Do not judge quality or authenticity.',
}

const S = { type: 'STRING' }
const NS = { type: 'STRING', nullable: true }
const SCHEMAS: Record<OcrMode, unknown> = {
  rx: {
    type: 'OBJECT',
    properties: { lines: { type: 'ARRAY', items: { type: 'OBJECT', properties: { text: S, strength: NS, form: NS }, required: ['text'] } } },
    required: ['lines'],
  },
  strip: {
    type: 'OBJECT',
    properties: { product: NS, batchNo: NS, manufacturer: NS, mfgDate: NS, expDate: NS },
  },
}

const json = (body: unknown, status = 200, extra: Record<string, string> = {}) =>
  new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', ...extra } })
const fail = (status: number, error: string, extra: Record<string, string> = {}) => json({ error }, status, extra)

/** Budget from env, clamped so the client (8 s, src/data/ocr.ts) always outlasts the server. */
export function timeoutFromEnv(env: OcrEnv, fallback: number): number {
  const n = Number(env.GEMINI_TIMEOUT_MS)
  return Number.isFinite(n) && n > 0 ? Math.min(7500, Math.max(1000, Math.round(n))) : fallback
}

/** Gemini thinking config from env; undefined leaves the model default. */
export function thinkingFromEnv(env: OcrEnv): Record<string, unknown> | undefined {
  const v = env.GEMINI_THINKING?.trim().toLowerCase()
  if (!v) return undefined
  if (/^\d{1,5}$/.test(v)) return { thinkingBudget: Number(v) }
  if (['minimal', 'low', 'medium', 'high'].includes(v)) return { thinkingLevel: v }
  return undefined
}

/** The whole handler, with `fetch` injectable for tests. */
export async function handleOcr(request: Request, env: OcrEnv, fetchImpl: typeof fetch = fetch, timeoutMs?: number): Promise<Response> {
  if (request.method !== 'POST') return fail(405, 'method_not_allowed')
  if (!env.GEMINI_API_KEY) return fail(503, 'ocr_unavailable') // fast: before reading the body

  const declared = Number(request.headers.get('content-length') ?? '0')
  if (declared > MAX_BODY_CHARS) return fail(413, 'image_too_large')
  let body: { imageBase64?: unknown; mode?: unknown }
  try {
    const text = await request.text()
    if (text.length > MAX_BODY_CHARS) return fail(413, 'image_too_large')
    body = JSON.parse(text) as typeof body
  } catch {
    return fail(400, 'bad_request')
  }
  const mode = body?.mode === 'strip' ? 'strip' : body?.mode === 'rx' || body?.mode === undefined ? 'rx' : null
  const raw = typeof body?.imageBase64 === 'string' ? body.imageBase64.replace(/^data:image\/[a-z]+;base64,/, '') : ''
  if (!mode || !raw || !/^[A-Za-z0-9+/]+={0,2}$/.test(raw)) return fail(400, 'bad_request')
  if (Math.floor((raw.length * 3) / 4) > MAX_IMAGE_BYTES) return fail(413, 'image_too_large')

  const model = env.GEMINI_MODEL || DEFAULT_MODEL
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`
  const limit = timeoutMs ?? timeoutFromEnv(env, UPSTREAM_TIMEOUT_MS)
  const thinking = thinkingFromEnv(env)
  const started = Date.now()
  let attempts = 0
  // Diagnostics only: upstream time, attempts and status code. Never the image, the key or the upstream body.
  const diag = (status?: number): Record<string, string> => ({
    'server-timing': `upstream;dur=${Date.now() - started}`,
    'x-upstream-attempts': String(attempts),
    ...(status ? { 'x-upstream-status': String(status) } : {}),
  })
  const requestBody = JSON.stringify({
    contents: [{ role: 'user', parts: [{ text: PROMPTS[mode] }, { inline_data: { mime_type: 'image/jpeg', data: raw } }] }],
    generationConfig: { temperature: 0, responseMimeType: 'application/json', responseSchema: SCHEMAS[mode], ...(thinking ? { thinkingConfig: thinking } : {}) },
  })
  let upstream: Response | null = null
  // One deadline for the whole call; at most one retry, and only when Google says it is overloaded.
  for (;;) {
    const left = limit - (Date.now() - started)
    const controller = new AbortController()
    const timer = setTimeout(() => controller.abort(), Math.max(0, left))
    attempts += 1
    try {
      upstream = await fetchImpl(url, {
        method: 'POST',
        signal: controller.signal,
        headers: { 'content-type': 'application/json', 'x-goog-api-key': env.GEMINI_API_KEY },
        body: requestBody,
      })
    } catch (e) {
      const aborted = (e as { name?: string })?.name === 'AbortError'
      return fail(aborted ? 504 : 502, aborted ? 'timeout' : 'upstream_error', diag())
    } finally {
      clearTimeout(timer)
    }
    const retry = attempts === 1 && RETRYABLE.has(upstream.status) && limit - (Date.now() - started) >= MIN_RETRY_MS
    if (!retry) break
  }
  if (!upstream.ok) return fail(502, 'upstream_error', diag(upstream.status)) // status only; the upstream body is not echoed or logged

  let parsed: unknown
  try {
    const out = (await upstream.json()) as { candidates?: { content?: { parts?: { text?: string }[] } }[] }
    const text = out.candidates?.[0]?.content?.parts?.map((p) => p.text ?? '').join('') ?? ''
    parsed = JSON.parse(text.replace(/^```(?:json)?\s*|\s*```$/g, ''))
  } catch {
    return fail(502, 'unreadable_output', diag(upstream.status))
  }
  return json(mode === 'rx' ? { lines: sanitizeRxLines(parsed) } : sanitizeStrip(parsed), 200, diag())
}

/** Pages entry point (all methods; anything but POST gets 405). */
export const onRequest = (ctx: { request: Request; env: OcrEnv }): Promise<Response> => handleOcr(ctx.request, ctx.env)
