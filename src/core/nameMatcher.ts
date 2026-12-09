// Name matcher (issue #9, docs/PLAN.md §6.2). Owner: Manoj. Pure: no React, no fetch, no clock.
//
// NAMES are matched FUZZILY here; COMPOSITIONS are matched EXACTLY elsewhere (compositionKey.ts). This module only
// proposes up to 3 candidates for a prescription line; the patient taps the right one (human gate 1). It never
// auto-selects and never pre-selects, and an empty result means "show type-ahead".
//
// 1. normalize: lowercase, OCR digit fixes inside number tokens ("5OO" -> "500"), strip pack words, drop "mg".
// 2. candidates from a trigram index over names + aliases (built once at load).
// 3. score = weighted Levenshtein similarity (OCR confusion pairs cost 0.3), also on sorted tokens; a number in
//    the line that the candidate does not have costs 0.3 (strength tokens must agree).
// 4. top 3 with score >= 0.45.

import type { Product } from './types'

export const MATCH_THRESHOLD = 0.45
export const STRENGTH_PENALTY = 0.3
export const CONFUSION_COST = 0.3
export const MAX_CANDIDATES = 3
/** How many trigram-overlap leaders get the full (weighted Levenshtein) score. */
const SHORTLIST = 300

/** Words that say nothing about which medicine it is. Dosage forms other than tablet/capsule are kept. */
const STOP = new Set(['tab', 'tabs', 'tablet', 'tablets', 'cap', 'caps', 'capsule', 'capsules', 'strip', 'strips', 'ip', 'bp', 'usp', 'mg', 'and', 'hydrochloride', 'hcl'])
/** Release words: one the line does not have costs more than an ordinary extra word (SR != plain). */
const RELEASE_WORDS = new Set(['sr', 'er', 'xr', 'cr', 'mr', 'dr', 'pr', 'od', 'xl', 'cd'])
/** Release phrases in generic (Jan Aushadhi) names -> the short forms brands and prescriptions use. */
const RELEASE: [RegExp, string][] = [
  [/\b(?:sustained|prolonged)[ -]release\b/g, ' sr '],
  [/\bextended[ -]release\b/g, ' er '],
  [/\bcontrolled[ -]release\b/g, ' cr '],
  [/\b(?:gastro[ -]resistant|delayed[ -]release|enteric[ -]coated)\b/g, ' dr '],
]
/** Dosing instructions that OCR often keeps on the line (no medical meaning is read from them). */
const DOSING = /\b\d\s*-\s*\d\s*-\s*\d\b|\bx?\s*\d+\s*(?:days?|weeks?|months?)\b|\b(?:od|bd|bid|tds|tid|qid|hs|sos|stat|rx|after|before|food|meals?)\b/g

/** Inside a token that has a digit, OCR letters that look like digits become digits ("5OO" -> "500", "l0" -> "10"). */
function fixNumberToken(tok: string): string {
  const m = /^([\dolis.]*\d[\dolis.]*)(mg|mcg|ml|gm|g|iu)?$/.exec(tok)
  if (!m) return tok
  return m[1]!.replace(/o/g, '0').replace(/[li]/g, '1').replace(/s/g, '5') + (m[2] ?? '')
}

/** Lowercase, OCR digit fixes, pack words out, numbers split from units, spaces collapsed. Idempotent. */
export function normalize(text: string): string {
  let lower = text.toLowerCase()
  for (const [re, short] of RELEASE) lower = lower.replace(re, short)
  const s = lower
    .replace(/\b\d+\s*'s\b/g, ' ') // "10's" pack size
    .replace(/(?<!\d)\.|\.(?!\d)/g, ' ') // dots only inside numbers
    .replace(/[^a-z0-9.]+/g, ' ')
    .split(' ')
    .map(fixNumberToken)
    .join(' ')
    .replace(/(\d)([a-z])/g, '$1 $2')
    .replace(/([a-z])(\d)/g, '$1 $2')
  return s
    .split(' ')
    .filter((t) => t && !STOP.has(t))
    .join(' ')
}

function trigrams(s: string): string[] {
  const p = ` ${s} `
  const out = new Set<string>()
  for (let i = 0; i + 3 <= p.length; i++) out.add(p.slice(i, i + 3))
  return [...out]
}

const PAIRS = new Set(['l1', '1l', '0o', 'o0', '5s', 's5', '8b', 'b8', 'il', 'li', 'i1', '1i'])
const MULTI: [string, string][] = [['rn', 'm'], ['cl', 'd'], ['ii', 'u'], ['vv', 'w']]

/** Levenshtein distance where OCR look-alikes (l/1, 0/o, 5/s, 8/b, rn/m, cl/d, ii/u) cost 0.3. */
export function weightedLevenshtein(a: string, b: string): number {
  const n = a.length
  const m = b.length
  let prev2 = new Float64Array(m + 1) // row i-2
  let prev = new Float64Array(m + 1) // row i-1
  let cur = new Float64Array(m + 1)
  for (let j = 0; j <= m; j++) prev[j] = j
  for (let i = 1; i <= n; i++) {
    cur[0] = i
    const ca = a.charCodeAt(i - 1)
    const a2 = i >= 2 ? a.slice(i - 2, i) : ''
    for (let j = 1; j <= m; j++) {
      const cb = b.charCodeAt(j - 1)
      const sub = ca === cb ? 0 : PAIRS.has(String.fromCharCode(ca, cb)) ? CONFUSION_COST : 1
      let best = Math.min(prev[j]! + 1, cur[j - 1]! + 1, prev[j - 1]! + sub)
      if (a2 || j >= 2) {
        const b2 = j >= 2 ? b.slice(j - 2, j) : ''
        for (const [two, one] of MULTI) {
          if (a2 === two && cb === one.charCodeAt(0)) best = Math.min(best, prev2[j - 1]! + CONFUSION_COST)
          if (b2 === two && ca === one.charCodeAt(0)) best = Math.min(best, prev[j - 2]! + CONFUSION_COST)
        }
      }
      cur[j] = best
    }
    ;[prev2, prev, cur] = [prev, cur, prev2]
  }
  return prev[m]!
}

function similarity(a: string, b: string): number {
  const len = Math.max(a.length, b.length)
  return len === 0 ? 0 : 1 - weightedLevenshtein(a, b) / len
}

const sortTokens = (s: string) => s.split(' ').sort().join(' ')
const isNum = (t: string) => /^\d/.test(t)

/**
 * Every word of the line found in the name (numbers exactly, words fuzzily), so "metformin 500 sr" finds
 * "Metformin Hydrochloride Prolonged release Tablets IP 500 mg". Capped at 0.9 so an exact name still ranks first;
 * each extra word in the name costs 0.02, an extra release word (SR, ER...) 0.1 and an extra number 0.05 (an extra
 * strength usually means a combination).
 */
function containment(qTokens: readonly string[], nameTokens: readonly string[]): number {
  if (qTokens.length < 2) return 0
  let found = 0
  const used = new Set<number>()
  for (const t of qTokens) {
    let best = -1
    let bestSim = 0
    nameTokens.forEach((nt, k) => {
      if (used.has(k)) return
      const sim = isNum(t) || isNum(nt) ? (isNum(t) && isNum(nt) && Number(t) === Number(nt) ? 1 : 0) : similarity(t, nt)
      if (sim > bestSim) [best, bestSim] = [k, sim]
    })
    if (bestSim < 0.75) return 0
    used.add(best)
    found += bestSim
  }
  const penalty = nameTokens.reduce((sum, t, k) => sum + (used.has(k) ? 0 : isNum(t) ? 0.05 : RELEASE_WORDS.has(t) ? 0.1 : 0.02), 0)
  return Math.max(0, (0.9 * found) / qTokens.length - penalty)
}

const numbersOf = (s: string) => new Set(s.split(' ').filter((t) => /^\d/.test(t)).map((t) => String(Number(t))))

export interface NameIndex {
  products: readonly Product[]
  /** Normalized names and aliases; `owner[i]` is the product index of `names[i]`. */
  names: string[]
  /** Same names with tokens sorted (word-order-free comparison). */
  namesSorted: string[]
  owner: Int32Array
  /** Trigram -> name indexes. */
  grams: Map<string, number[]>
  /** Name indexes sorted by normalized name (prefix search). */
  sorted: Int32Array
  /** Reused trigram-count buffer (one per index; reset after every query). */
  scratch: Uint16Array
}

/** Build once at load (~38k names). */
export function buildNameIndex(products: readonly Product[]): NameIndex {
  const names: string[] = []
  const owner: number[] = []
  products.forEach((p, pi) => {
    const seen = new Set<string>()
    for (const raw of [p.name, ...p.aliases]) {
      const n = normalize(raw)
      if (!n || seen.has(n)) continue
      seen.add(n)
      names.push(n)
      owner.push(pi)
    }
  })
  const grams = new Map<string, number[]>()
  names.forEach((n, i) => {
    for (const g of trigrams(n)) {
      const list = grams.get(g)
      if (list) list.push(i)
      else grams.set(g, [i])
    }
  })
  const sorted = Int32Array.from(names.keys()).sort((x, y) => (names[x]! < names[y]! ? -1 : names[x]! > names[y]! ? 1 : x - y))
  return { products, names, namesSorted: names.map(sortTokens), owner: Int32Array.from(owner), grams, sorted, scratch: new Uint16Array(names.length) }
}

export interface MatchCandidate {
  product: Product
  /** 0-1 after the strength penalty. Used for ordering only; never shown as a percentage. */
  score: number
  /** 1 = the product has a composition key (alternatives possible); 0 = name only ("show the pharmacist"). */
  tier: 0 | 1
}

/** Trigram-overlap leaders for a normalized query. */
function shortlist(q: string, index: NameIndex, size: number): number[] {
  const counts = index.scratch
  const touched: number[] = []
  const qGrams = trigrams(q)
  for (const g of qGrams)
    for (const i of index.grams.get(g) ?? []) {
      if (counts[i] === 0) touched.push(i)
      counts[i]!++
    }
  const buckets: number[][] = Array.from({ length: qGrams.length + 1 }, () => [])
  for (const i of touched) {
    buckets[counts[i]!]!.push(i)
    counts[i] = 0
  }
  const out: number[] = []
  for (let c = qGrams.length; c > 0 && out.length < size; c--) for (const i of buckets[c]!.sort((x, y) => x - y)) if (out.length < size) out.push(i)
  return out
}

/** Score every shortlisted name; best score per product, ordered by score, then tier, then name length, then id. */
function scored(q: string, index: NameIndex, nameIdx: Iterable<number>): (MatchCandidate & { pi: number })[] {
  const qNums = numbersOf(q)
  const qSorted = sortTokens(q)
  const qTokens = q.split(' ')
  const best = new Map<number, number>()
  for (const i of nameIdx) {
    const name = index.names[i]!
    let s = Math.max(similarity(q, name), similarity(qSorted, index.namesSorted[i]!), containment(qTokens, name.split(' ')))
    if (qNums.size) {
      const nNums = numbersOf(name)
      if ([...qNums].some((x) => !nNums.has(x))) s -= STRENGTH_PENALTY
    }
    const pi = index.owner[i]!
    if (s > (best.get(pi) ?? -Infinity)) best.set(pi, s)
  }
  return [...best.entries()]
    .map(([pi, score]) => {
      const product = index.products[pi]!
      return { pi, product, score: Math.round(score * 1000) / 1000, tier: (product.key === null ? 0 : 1) as 0 | 1 }
    })
    .sort(
      (a, b) =>
        b.score - a.score || b.tier - a.tier || a.product.name.length - b.product.name.length || a.product.id.localeCompare(b.product.id),
    )
    .filter(dedupe())
}

/** Same name + same composition is shown once (the data repeats some brand rows, e.g. two "Telma 40 Tablet"). */
function dedupe(): (c: { product: Product }) => boolean {
  const seen = new Set<string>()
  return ({ product }) => {
    const id = `${product.name.toLowerCase()}|${product.key ?? product.id}`
    if (seen.has(id)) return false
    seen.add(id)
    return true
  }
}

/**
 * Up to 3 candidates for one prescription line (OCR or typed), score >= 0.45. `[]` -> the UI shows type-ahead.
 * Never auto-select: the caller shows these for the patient to tap.
 */
export function matchLine(text: string, index: NameIndex, limit = MAX_CANDIDATES): MatchCandidate[] {
  const q = normalize(text.toLowerCase().replace(DOSING, ' '))
  if (q.replace(/[^a-z]/g, '').length < 3) return []
  return scored(q, index, shortlist(q, index, SHORTLIST))
    .filter((c) => c.score >= MATCH_THRESHOLD)
    .slice(0, limit)
    .map(({ product, score, tier }) => ({ product, score, tier }))
}

/**
 * Type-ahead (always works offline): names that start with the typed text first (shortest first), then fuzzy
 * trigram matches. Returns products, never pre-selected.
 */
export function search(query: string, index: NameIndex, limit = 8): Product[] {
  const q = normalize(query)
  if (!q) return []
  const out: Product[] = []
  const seen = new Set<number>()
  const fresh = dedupe()
  const push = (pi: number) => {
    if (!seen.has(pi) && out.length < limit) {
      seen.add(pi)
      const product = index.products[pi]!
      if (fresh({ product })) out.push(product)
    }
  }
  // binary search for the first name >= q, then walk while names start with q
  let lo = 0
  let hi = index.sorted.length
  while (lo < hi) {
    const mid = (lo + hi) >> 1
    if (index.names[index.sorted[mid]!]! < q) lo = mid + 1
    else hi = mid
  }
  const prefix: number[] = []
  for (let k = lo; k < index.sorted.length && prefix.length < 400; k++) {
    const i = index.sorted[k]!
    if (!index.names[i]!.startsWith(q)) break
    prefix.push(i)
  }
  prefix.sort((x, y) => index.names[x]!.length - index.names[y]!.length || x - y).forEach((i) => push(index.owner[i]!))
  // A single character can identify a prefix, but is too short for a useful fuzzy match.
  if (q.length === 1) return out
  if (out.length < limit) for (const c of scored(q, index, shortlist(q, index, 100))) if (c.score >= MATCH_THRESHOLD) push(c.pi)
  return out
}
