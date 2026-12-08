// OCR lines -> prescription lines with a top-3 shortlist (issue #24). Pure; no React, no fetch.
// The shortlist is never pre-selected: the patient taps the medicine (human gate 1, CLAUDE.md §2).

import { matchLine, type NameIndex } from './nameMatcher'
import { isIllegible, type OcrLine } from './ocrResult'
import type { Product } from './types'

export interface ReadLine {
  /** What the photo said, shown to the patient next to the shortlist. */
  rawText: string
  /** Up to 3, best first; empty = no medicine found by that name. */
  candidates: Product[]
}

export interface ReadResult {
  lines: ReadLine[]
  /** Lines the model marked illegible ("?"); the patient types these. */
  unreadable: number
}

/** The text to match: the line, plus the strength when the model split it out and the line lacks it. */
export function matchText(line: OcrLine): string {
  const text = line.text.trim()
  const strength = line.strength?.trim()
  if (!strength) return text
  const digits = strength.replace(/[^0-9.]/g, '')
  return digits && text.includes(digits) ? text : `${text} ${strength}`
}

export function linesFromOcr(ocr: OcrLine[], index: NameIndex): ReadResult {
  const lines: ReadLine[] = []
  let unreadable = 0
  const seen = new Set<string>()
  for (const line of ocr) {
    if (isIllegible(line) || !line.text.trim()) {
      unreadable += 1
      continue
    }
    const rawText = line.text.trim()
    const dedupeKey = rawText.toLowerCase()
    if (seen.has(dedupeKey)) continue
    seen.add(dedupeKey)
    lines.push({ rawText, candidates: matchLine(matchText(line), index).map((c) => c.product) })
  }
  return { lines, unreadable }
}
