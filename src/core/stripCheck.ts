// Strip check (issue #43, docs/PLAN.md §6.11). Owner: Manoj. Pure: no React, no fetch, no clock.
//
// Looks a batch up in the CDSCO "Not of Standard Quality" / spurious lists (public/data/nsq.json, #42).
// - The batch number must match EXACTLY after normalisation (case, spaces, "-", "/", ".", a "Batch No." prefix, and
//   O->0 / I->1 next to a digit, the usual OCR and typing confusions).
// - A batch alone can collide between makers, so the product OR the manufacturer must also agree (fuzzy >= 0.6).
//   Batch only, no product and no maker -> 'need_more'.
// - The result is data only (status + matched rows + months checked). The screen words it from src/i18n:
//   flagged -> "Pause and ask the pharmacist"; no_match -> "Not on the lists we checked (<months>). This is not a
//   guarantee." This module never says, returns or implies that a strip is good, real or counterfeit.

import { normalize, weightedLevenshtein } from './nameMatcher'
import type { NsqRecord, StripCheckResult } from './types'

export const STRIP_MATCH_THRESHOLD = 0.6
/** A query word counts as found in a name when it is at least this similar to one of the name's words. */
const WORD_MATCH = 0.8

/** What the patient typed or the strip photo pre-filled. Empty strings count as missing. */
export interface StripQuery {
  product?: string | null
  batchNo?: string | null
  manufacturer?: string | null
}

/** The NSQ lists as loaded by the bundle (`bundle.nsq`): the months covered and the rows. */
export interface NsqLists {
  months: readonly string[]
  rows: readonly NsqRecord[]
}

/** Which inputs the screen should ask for when the result is 'need_more'. */
export type StripMissing = 'batchNo' | 'productOrMaker'

const has = (s: string | null | undefined): s is string => typeof s === 'string' && s.trim() !== ''

/**
 * "B.No.: kfp-25 b114" -> "KFP25B114". Uppercase; drop a "Batch No" / "B. No" / "Lot No" prefix; drop spaces, "-",
 * "/", "."; an O next to a digit becomes 0 and an I next to a digit becomes 1 ("2O5" -> "205", "B1I4" -> "B114").
 */
export function normalizeBatch(raw: string | null | undefined): string {
  if (!has(raw)) return ''
  let s = raw
    .toUpperCase()
    .trim()
    .replace(/^(?:BATCH\s*(?:NO|NUMBER)?|B\s*\.?\s*NO|LOT\s*(?:NO|NUMBER)?)\s*[.:#-]*\s*/, '')
    .replace(/[\s\-/.]+/g, '')
  for (;;) {
    const next = s.replace(/(?<=\d)[OI]|[OI](?=\d)/g, (c) => (c === 'O' ? '0' : '1'))
    if (next === s) return s
    s = next
  }
}

function similarity(a: string, b: string): number {
  const len = Math.max(a.length, b.length)
  return len === 0 ? 0 : 1 - weightedLevenshtein(a, b) / len
}

/** Share of the query's words found (fuzzily) among the name's words; 0 when the query has no words. */
function wordsFound(query: readonly string[], name: readonly string[]): number {
  if (query.length === 0) return 0
  let found = 0
  for (const q of query) if (name.some((n) => similarity(q, n) >= WORD_MATCH)) found++
  return found / query.length
}

const words = (s: string) => s.split(' ').filter((t) => t.length >= 3 && !/^\d/.test(t))

/** Product names: same normalisation as the name matcher (pack words, "mg", OCR digit fixes). 0..1. */
export function productSimilarity(query: string, listed: string): number {
  const q = normalize(query)
  const l = normalize(listed)
  if (!q || !l) return 0
  return Math.max(similarity(q, l), wordsFound(words(q), words(l)))
}

/** Company-form words that say nothing about which maker it is. */
const CORPORATE = new Set(['m', 's', 'pvt', 'private', 'ltd', 'limited', 'llp', 'inc', 'co', 'company', 'corp', 'the', 'and', 'india', 'unit'])
/** Common trade words: never enough on their own to say two makers agree. */
const GENERIC = new Set([
  'pharma', 'pharmaceutical', 'pharmaceuticals', 'labs', 'lab', 'laboratories', 'laboratory', 'healthcare', 'health',
  'lifesciences', 'life', 'sciences', 'science', 'formulations', 'formulation', 'remedies', 'biotech', 'bio', 'tech',
  'healthline', 'industries', 'drugs', 'medicare', 'medicines', 'organics', 'chemicals', 'biologicals', 'lifecare',
  'impex', 'enterprises', 'international', 'global', 'medical', 'care', 'products', 'herbals', 'research',
])
/** Makers as published for spurious rows: not a name, never a match. */
const PLACEHOLDER = /^(?:under investigation|not known|unknown|not available)$/

/** CDSCO prints "Name ,address"; keep the name, lowercase, drop punctuation and company-form words. */
export function makerName(raw: string): string {
  const name = raw.split(',')[0] ?? ''
  return name
    .toLowerCase()
    .replace(/\bm\s*\/\s*s\b/g, ' ')
    .replace(/[^a-z0-9]+/g, ' ')
    .split(' ')
    .filter((t) => t && !CORPORATE.has(t))
    .join(' ')
}

/** Manufacturer names, 0..1. The distinctive words decide; trade words alone ("Pharma", "Labs") never agree. */
export function makerSimilarity(query: string, listed: string): number {
  const q = makerName(query)
  const l = makerName(listed)
  if (!q || !l || PLACEHOLDER.test(l)) return 0
  const distinct = (s: string) => words(s).filter((t) => !GENERIC.has(t))
  const qd = distinct(q)
  if (qd.length === 0) return 0
  return Math.max(similarity(q, l), wordsFound(qd, distinct(l)))
}

/** What the screen should ask for before a check can run ([] = ready). */
export function stripMissing(query: StripQuery): StripMissing[] {
  const out: StripMissing[] = []
  if (!normalizeBatch(query.batchNo)) out.push('batchNo')
  if (!has(query.product) && !has(query.manufacturer)) out.push('productOrMaker')
  return out
}

/**
 * Look a strip up in the NSQ lists. 'flagged' only when the batch matches exactly AND the product or the maker agrees;
 * matches are newest alert first. 'need_more' when the batch or both product and maker are missing (matches empty,
 * even if the batch alone is on a list). Otherwise 'no_match'. `monthsChecked` is always the lists' months.
 */
export function checkStrip(query: StripQuery, nsq: NsqLists): StripCheckResult {
  const monthsChecked = [...nsq.months]
  if (stripMissing(query).length > 0) return { result: 'need_more', matches: [], monthsChecked }
  const batch = normalizeBatch(query.batchNo)
  const matches = nsq.rows
    .filter((r) => normalizeBatch(r.batchNo) === batch)
    .filter(
      (r) =>
        (has(query.product) && productSimilarity(query.product, r.product) >= STRIP_MATCH_THRESHOLD) ||
        (has(query.manufacturer) && makerSimilarity(query.manufacturer, r.manufacturer) >= STRIP_MATCH_THRESHOLD),
    )
    .sort((a, b) => b.alertMonth.localeCompare(a.alertMonth))
  return { result: matches.length > 0 ? 'flagged' : 'no_match', matches, monthsChecked }
}
