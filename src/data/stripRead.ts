// Strip photo -> pre-filled strip-check fields (issue #45, PLAN §7.3). Owner: Manoj. Used by S11 (#44).
//
// photo -> compressPhoto (<= 1600 px JPEG, in memory) -> /api/ocr mode 'strip' (8 s timeout, DECISIONS D10) ->
// fields the patient then confirms or edits before checkStrip runs. AI only copies the printed text; it never judges
// the strip. The photo is never stored: not in localStorage, not in the store, not in any cache; nothing here keeps a
// reference to it after the call returns.

import type { StripMissing } from '@/core/stripCheck'
import { stripMissing } from '@/core/stripCheck'
import type { StripRead } from '@/core/ocrResult'
import { compressPhoto } from './image'
import { readStrip, type OcrFailure } from './ocr'

/** Why no fields could be pre-filled. The screen then shows the empty manual form with a short message. */
export type StripReadFailure =
  | OcrFailure // 'offline' | 'timeout' | 'unavailable' | 'too_large' | 'error'
  | 'unreadable_photo' // the image could not be decoded / compressed
  | 'nothing_read' // the model returned no product, batch or maker

/** Values for the three S11 inputs ('' = not read; the patient types it) plus the printed dates, if read. */
export interface StripPrefill {
  product: string
  batchNo: string
  manufacturer: string
  mfgDate: string | null
  expDate: string | null
}

export type StripReadResult =
  | {
      ok: true
      fields: StripPrefill
      /** What is still needed before a check can run (same rule as checkStrip). */
      missing: StripMissing[]
      /** The batch could not be read (small or embossed print): show "Couldn't read the batch — type it". */
      batchUnreadable: boolean
    }
  | { ok: false; reason: StripReadFailure }

export interface StripReadOptions {
  /** Defaults to compressPhoto (canvas; browser only). Injectable for tests. */
  compress?: (photo: Blob) => Promise<string>
  fetchImpl?: typeof fetch
  timeoutMs?: number
  online?: boolean
}

/** Pure: what the model read -> pre-fill result. */
export function prefillFromStripRead(read: StripRead): StripReadResult {
  if (!read.product && !read.batchNo && !read.manufacturer) return { ok: false, reason: 'nothing_read' }
  const fields: StripPrefill = {
    product: read.product ?? '',
    batchNo: read.batchNo ?? '',
    manufacturer: read.manufacturer ?? '',
    mfgDate: read.mfgDate,
    expDate: read.expDate,
  }
  const missing = stripMissing(fields)
  return { ok: true, fields, missing, batchUnreadable: missing.includes('batchNo') }
}

/** Strip photo -> pre-filled fields or a failure reason. Never throws. */
export async function readStripPhoto(photo: Blob, opts: StripReadOptions = {}): Promise<StripReadResult> {
  let imageBase64: string
  try {
    imageBase64 = await (opts.compress ?? compressPhoto)(photo)
  } catch {
    return { ok: false, reason: 'unreadable_photo' }
  }
  if (!imageBase64) return { ok: false, reason: 'unreadable_photo' }
  const r = await readStrip(imageBase64, { fetchImpl: opts.fetchImpl, timeoutMs: opts.timeoutMs, online: opts.online })
  return r.ok ? prefillFromStripRead(r.value) : { ok: false, reason: r.reason }
}
