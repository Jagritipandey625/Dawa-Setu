import { describe, expect, it } from 'vitest'
import { fileURLToPath } from 'node:url'
import { readFileSync, readdirSync } from 'node:fs'
import { join } from 'node:path'
import type { Comp, StockOutlook } from '../core/types'
import { strings } from '../i18n/strings'
import { compositionText } from './composition'
import { evidenceText, stockBadgeFor, stockBadgeForOutlook, strengthWord } from './badge'
import { agoLabel } from './time'

// Issue #3. Design system: docs/PLAN.md §8. Copy rules: CLAUDE.md §2.
// These cover the pure parts; the components themselves are checked by eye at /#ui
// (no DOM test runner yet, which would mean a new dependency).

describe('stockBadgeFor (#3)', () => {
  it('gives each freshness state its own word, icon and colour', () => {
    const verified = stockBadgeFor('VERIFIED', 'outlet_sheet')
    const estimated = stockBadgeFor('ESTIMATED')
    const unknown = stockBadgeFor('UNKNOWN')

    const keys = [verified.key, estimated.key, unknown.key]
    const icons = [verified.icon, estimated.icon, unknown.icon]
    const tones = [verified.tone, estimated.tone, unknown.tone]

    // Colour is never the only signal (PLAN §8): the word and the icon differ too.
    expect(new Set(keys).size).toBe(3)
    expect(new Set(icons).size).toBe(3)
    expect(new Set(tones).size).toBe(3)
  })

  it('names the source that verified it', () => {
    expect(stockBadgeFor('VERIFIED', 'counter_tap').key).toBe('stock.availableCounter')
    expect(stockBadgeFor('VERIFIED', 'outlet_sheet').key).toBe('stock.availableSheet')
  })

  it('never says available for a patient report', () => {
    // patient_report can only ever reach ESTIMATED (CLAUDE.md §2); the word follows the freshness.
    expect(stockBadgeFor('ESTIMATED', 'patient_report').key).toBe('stock.possiblyAvailable')
    expect(strings.en['stock.possiblyAvailable']).not.toMatch(/^Available/)
  })
})

describe('agoLabel (#3)', () => {
  const now = new Date('2026-12-09T10:00:00Z')
  const ago = (ms: number) => new Date(now.getTime() - ms).toISOString()

  it('returns null without a usable timestamp, so no claim can render', () => {
    expect(agoLabel(null, now)).toBeNull()
    expect(agoLabel('not a date', now)).toBeNull()
  })

  it('counts minutes, hours and days', () => {
    expect(agoLabel(ago(30_000), now)).toEqual({ key: 'time.justNow', params: { n: 0 } })
    expect(agoLabel(ago(25 * 60_000), now)).toEqual({ key: 'time.minutesAgo', params: { n: 25 } })
    expect(agoLabel(ago(3 * 3_600_000), now)).toEqual({ key: 'time.hoursAgo', params: { n: 3 } })
    expect(agoLabel(ago(47 * 3_600_000), now)).toEqual({ key: 'time.hoursAgo', params: { n: 47 } })
    expect(agoLabel(ago(49 * 3_600_000), now)).toEqual({ key: 'time.daysAgo', params: { n: 2 } })
  })
})

describe('compositionText (#3)', () => {
  const metformin: Comp[] = [
    { saltId: 'metformin_hcl', saltName: 'Metformin', strengthValue: 500, strengthUnit: 'mg' },
  ]

  it('reads salt, strength, form and release', () => {
    expect(compositionText(metformin, 'tablet', 'SR')).toBe('Metformin 500 mg · tablet · SR')
  })

  it('always shows the release type, so SR is never mistaken for IR', () => {
    const ir = compositionText(metformin, 'tablet', 'IR')
    const sr = compositionText(metformin, 'tablet', 'SR')
    expect(ir).not.toBe(sr)
    expect(ir).toContain('IR')
  })

  it('joins the parts of a combination', () => {
    const fdc: Comp[] = [
      { saltId: 'amlodipine_besilate', saltName: 'Amlodipine', strengthValue: 5, strengthUnit: 'mg' },
      { saltId: 'telmisartan', saltName: 'Telmisartan', strengthValue: 40, strengthUnit: 'mg' },
    ]
    expect(compositionText(fdc, 'tablet', 'IR')).toBe('Amlodipine 5 mg + Telmisartan 40 mg · tablet · IR')
  })

  it('drops a missing strength or form instead of inventing one', () => {
    const noStrength: Comp[] = [
      { saltId: 'halothane', saltName: 'Halothane', strengthValue: null, strengthUnit: null },
    ]
    expect(compositionText(noStrength, 'liquid', 'IR')).toBe('Halothane · liquid · IR')
    expect(compositionText(metformin, null, 'IR')).toBe('Metformin 500 mg · IR')
  })
})

describe('no hard-coded UI text (#3 acceptance)', () => {
  const SRC = fileURLToPath(new URL('../../src', import.meta.url))
  const I18N = join(SRC, 'i18n')

  // Code points, not a literal character class, so this file itself stays ASCII.
  function hasDevanagari(text: string): boolean {
    for (const ch of text) {
      const code = ch.codePointAt(0) ?? 0
      if (code >= 0x900 && code <= 0x97f) return true
    }
    return false
  }

  function filesUnder(dir: string): string[] {
    const out: string[] = []
    for (const entry of readdirSync(dir, { withFileTypes: true })) {
      const full = join(dir, entry.name)
      if (entry.isDirectory()) {
        if (full !== I18N) out.push(...filesUnder(full))
      } else if (/\.tsx?$/.test(entry.name)) {
        out.push(full)
      }
    }
    return out
  }

  it('keeps every Hindi string in src/i18n', () => {
    const offenders = filesUnder(SRC).filter((f) => hasDevanagari(readFileSync(f, 'utf8')))
    expect(offenders.map((f) => f.slice(SRC.length + 1)), offenders.join('\n')).toEqual([])
  })
})

describe('StockBadge v2 + How do we know? (#40)', () => {
  const ts = '2026-12-09T08:00:00Z'
  const o = (outlook: StockOutlook['outlook'], confidence: StockOutlook['confidence']): StockOutlook => ({
    outlook,
    confidence,
    strength: 3,
    newest: { source: 'outlet_sheet', ts, dataSource: 'sample_sheet' },
    lines: [],
  })

  it('gives all five badge kinds a distinct word and icon', () => {
    const specs = [
      stockBadgeForOutlook(o('recently_in', 'VERIFIED')),
      stockBadgeForOutlook(o('recently_in', 'ESTIMATED')),
      stockBadgeForOutlook(o('recently_out', 'VERIFIED')),
      stockBadgeForOutlook(o('mixed', 'ESTIMATED')),
      stockBadgeForOutlook(o('unknown', 'UNKNOWN')),
    ]
    expect(new Set(specs.map((s) => s.key)).size).toBe(5)
    expect(new Set(specs.map((s) => s.icon)).size).toBe(5)
  })

  it('says Available only for recently in + VERIFIED', () => {
    const available = (s: { key: string }) => s.key === 'stock.availableSheet' || s.key === 'stock.availableCounter'
    for (const outlook of ['recently_in', 'recently_out', 'mixed', 'unknown'] as const) {
      for (const confidence of ['VERIFIED', 'ESTIMATED', 'UNKNOWN'] as const) {
        const spec = stockBadgeForOutlook(o(outlook, confidence))
        expect(available(spec), `${outlook}/${confidence}`).toBe(outlook === 'recently_in' && confidence === 'VERIFIED')
      }
    }
    expect(stockBadgeForOutlook({ ...o('recently_in', 'VERIFIED'), newest: null }).key).toBe('stock.unknown')
  })

  it('puts evidence strength into words, never a number', () => {
    expect(strengthWord(null)).toBe('how.none')
    expect(strengthWord(1)).toBe('how.weak')
    expect(strengthWord(3)).toBe('how.some')
    expect(strengthWord(5)).toBe('how.strong')
  })

  it('turns engine evidence lines into i18n keys', () => {
    expect(evidenceText('sheet|2026-12-09T08:00:00Z')?.key).toBe('evidence.sheetUpdated')
    expect(evidenceText('counter|2026-12-09T08:00:00Z')?.key).toBe('evidence.fromCounter')
    expect(evidenceText('patients_got|2')).toEqual({ key: 'evidence.patientsGotToday', params: { n: 2 } })
    expect(evidenceText('patients_not_given|3')?.key).toBe('evidence.patientsNotGivenToday')
    expect(evidenceText('nonsense')).toBeNull()
  })
})
