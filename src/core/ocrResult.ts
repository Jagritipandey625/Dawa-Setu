// OCR result shapes and cleaning (issue #23, docs/PLAN.md §7.3). Owner: Manoj. Pure.
//
// Shared by the server proxy (functions/api/ocr.ts) and the browser client (src/data/ocr.ts). Model output is
// untrusted: everything is re-validated here, trimmed, capped, and anything unexpected is dropped. Nothing here
// judges quality, authenticity or dosage; it only copies what was read.

/** One prescription line as read. `text` is '?' when the model marked it illegible. */
export interface OcrLine {
  text: string
  strength: string | null
  form: string | null
}

/** Printed text read from a medicine strip (each field null when not readable). */
export interface StripRead {
  product: string | null
  batchNo: string | null
  manufacturer: string | null
  mfgDate: string | null
  expDate: string | null
}

export type OcrMode = 'rx' | 'strip'

export const MAX_LINES = 20
export const MAX_TEXT = 120
export const MAX_FIELD = 60

function cleanText(v: unknown, max: number): string | null {
  if (typeof v !== 'string') return null
  // keep printable text only; collapse whitespace
  // eslint-disable-next-line no-control-regex -- intentional: strip control characters from model output
  const s = v.replace(/[\u0000-\u001f\u007f]/g, ' ').replace(/\s+/g, ' ').trim()
  if (!s || /^(null|none|n\/a|unknown)$/i.test(s)) return null
  return s.slice(0, max)
}

/** `{ lines: [{ text, strength, form }] }` from the model -> clean lines (max 20). Anything else -> []. */
export function sanitizeRxLines(raw: unknown): OcrLine[] {
  const lines = (raw as { lines?: unknown } | null)?.lines
  if (!Array.isArray(lines)) return []
  const out: OcrLine[] = []
  for (const l of lines) {
    if (out.length >= MAX_LINES) break
    if (typeof l !== 'object' || l === null) continue
    const r = l as Record<string, unknown>
    const text = cleanText(r.text, MAX_TEXT)
    if (!text) continue
    out.push({ text, strength: cleanText(r.strength, MAX_FIELD), form: cleanText(r.form, MAX_FIELD) })
  }
  return out
}

/** Strip fields from the model -> clean StripRead (unknown fields null). */
export function sanitizeStrip(raw: unknown): StripRead {
  const r = (typeof raw === 'object' && raw !== null ? raw : {}) as Record<string, unknown>
  return {
    product: cleanText(r.product, MAX_FIELD),
    batchNo: cleanText(r.batchNo, MAX_FIELD),
    manufacturer: cleanText(r.manufacturer, MAX_FIELD),
    mfgDate: cleanText(r.mfgDate, MAX_FIELD),
    expDate: cleanText(r.expDate, MAX_FIELD),
  }
}

/** True when a line was marked illegible ('?'): the UI opens type-ahead for it. */
export function isIllegible(line: OcrLine): boolean {
  return /^\?+$/.test(line.text)
}
