import { describe, expect, it } from 'vitest'
import { fileURLToPath } from 'node:url'
import { readFileSync, readdirSync } from 'node:fs'
import { join } from 'node:path'
import { DEFAULT_LANG, LANGS, strings, t, type StringKey } from './strings'

// Issue #4 / test T21. Copy rules: CLAUDE.md §2, docs/PLAN.md §4.4.

/**
 * Words and phrases that must never reach a patient. Breaking this is a blocking bug,
 * not a style issue: each one either promises something we cannot promise, or decides
 * a medicine swap that only a pharmacist may decide.
 */
const BANNED = [
  'take this instead',
  'recommended',
  'best option',
  'equivalent',
  'safe to swap',
  'guaranteed',
  '100% available',
  'you will get it free',
  'fake',
]

/** Whole-word, case-insensitive, tolerant of line breaks inside a phrase. */
function toRegex(phrase: string): RegExp {
  const escaped = phrase.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/\s+/g, '\\s+')
  const prefix = /^\w/.test(phrase) ? '\\b' : ''
  const suffix = /\w$/.test(phrase) ? '\\b' : ''
  return new RegExp(`${prefix}${escaped}${suffix}`, 'i')
}

function bannedIn(text: string): string[] {
  return BANNED.filter((phrase) => toRegex(phrase).test(text))
}

/**
 * Drop comments, keeping string literals and JSX text.
 * CLAUDE.md §2 bans these words in **UI copy and code strings**; a comment that states
 * the rule (as `src/core/types.ts` does for the strip check) is correct and must pass.
 * String-aware, so a URL or a quoted "//" is not mistaken for a comment.
 */
function stripComments(source: string): string {
  type Mode = 'code' | 'line' | 'block' | "'" | '"' | '`'
  let out = ''
  let mode: Mode = 'code'
  let i = 0
  while (i < source.length) {
    const c = source[i]
    const n = source[i + 1]
    if (mode === 'code') {
      if (c === '/' && n === '/') { mode = 'line'; i += 2; continue }
      if (c === '/' && n === '*') { mode = 'block'; i += 2; continue }
      if (c === "'" || c === '"' || c === '`') mode = c
      out += c
      i += 1
      continue
    }
    if (mode === 'line') {
      if (c === '\n') { mode = 'code'; out += c }
      i += 1
      continue
    }
    if (mode === 'block') {
      if (c === '*' && n === '/') { mode = 'code'; i += 2 } else i += 1
      continue
    }
    // inside a string or template literal
    if (c === '\\') { out += c + (n ?? ''); i += 2; continue }
    if (c === mode) mode = 'code'
    out += c
    i += 1
  }
  return out
}

const SELF = fileURLToPath(import.meta.url)
const SRC = fileURLToPath(new URL('../../src', import.meta.url))

function sourceFiles(dir: string): string[] {
  const out: string[] = []
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const full = join(dir, entry.name)
    if (entry.isDirectory()) out.push(...sourceFiles(full))
    else if (/\.tsx?$/.test(entry.name) && full !== SELF) out.push(full)
  }
  return out
}

describe('banned words (T21)', () => {
  it('finds a banned phrase when one is added', () => {
    // Proves the scan below can fail: these are what a careless string would look like.
    expect(bannedIn('This is the recommended option')).toContain('recommended')
    expect(bannedIn('Same strength, so it is EQUIVALENT')).toContain('equivalent')
    expect(bannedIn('100%  available at the counter')).toContain('100% available')
    expect(bannedIn('You will get it free at the hospital')).toContain('you will get it free')
  })

  it('does not flag innocent words that merely contain a banned one', () => {
    // "guarantee" (the noun) is required copy for the strip check; "guaranteed" is not.
    expect(bannedIn('This is not a guarantee.')).toEqual([])
    expect(bannedIn('vi.useFakeTimers()')).toEqual([])
  })

  it('checks strings and JSX text but not comments that state the rule', () => {
    expect(bannedIn(stripComments('// never say "recommended" to a patient\nconst a = 1'))).toEqual([])
    expect(bannedIn(stripComments('/** Never "fake". */\nexport const x = 1'))).toEqual([])
    expect(bannedIn(stripComments('const msg = "recommended"'))).toContain('recommended')
    expect(bannedIn(stripComments('<p>Best option</p>'))).toContain('best option')
    expect(bannedIn(stripComments('const url = "https://x.test/recommended"'))).toContain('recommended')
  })

  it('has no banned phrase in any string or JSX text in src/**/*.{ts,tsx}', () => {
    const offenders: string[] = []
    for (const file of sourceFiles(SRC)) {
      const hits = bannedIn(stripComments(readFileSync(file, 'utf8')))
      if (hits.length) offenders.push(`${file.slice(SRC.length + 1)}: ${hits.join(', ')}`)
    }
    expect(offenders, offenders.join('\n')).toEqual([])
  })
})

describe('strings (#4)', () => {
  it('defaults to Hindi', () => {
    expect(DEFAULT_LANG).toBe('hi')
  })

  it('has the same keys in every language', () => {
    const enKeys = Object.keys(strings.en).sort()
    for (const lang of LANGS) {
      expect(Object.keys(strings[lang]).sort(), lang).toEqual(enKeys)
    }
  })

  it('has no empty phrase', () => {
    for (const lang of LANGS) {
      for (const [key, value] of Object.entries(strings[lang])) {
        expect(value.trim(), `${lang}.${key}`).not.toBe('')
      }
    }
  })

  it('switches every phrase when the language changes', () => {
    // Keys that are the same in both languages by design: the brand name, the language names,
    // abbreviations used as-is in Hindi, and a template that is only placeholders.
    const shared = new Set<StringKey>([
      'app.name',
      'lang.hi',
      'lang.en',
      'level.PHC',
      'level.CHC',
      's6.distanceExact',
    ])
    const keys = Object.keys(strings.en) as StringKey[]
    const differing = keys.filter((k) => !shared.has(k) && strings.hi[k] !== strings.en[k])
    expect(differing.length).toBe(keys.length - shared.size)
  })

  it('fills placeholders', () => {
    expect(t('govt.listedFree', { level: 'CHC' }, 'en')).toBe('Listed as free (CHC level)')
    expect(t('evidence.patientsGotToday', { n: 2 }, 'en')).toBe('Patients who got it today: 2')
    expect(t('govt.listedFree', { level: 'CHC' }, 'hi')).toContain('CHC')
  })

  it('leaves an unfilled placeholder visible instead of rendering a blank claim', () => {
    expect(t('price.legalMax', {}, 'en')).toBe('Legal maximum price (NPPA, {date})')
  })

  it('keeps the stock words the confidence engine needs', () => {
    for (const key of [
      'stock.availableSheet',
      'stock.availableCounter',
      'stock.possiblyAvailable',
      'stock.reportedOut',
      'stock.mixed',
      'stock.unknown',
    ] as StringKey[]) {
      expect(strings.hi[key], key).toBeTruthy()
    }
    // "Available" is only ever paired with a timestamp (CLAUDE.md §2).
    expect(strings.en['stock.availableSheet']).toContain('{ago}')
    expect(strings.en['stock.availableCounter']).toContain('{ago}')
    expect(strings.en['stock.unknown']).not.toMatch(/available/i)
  })
})
