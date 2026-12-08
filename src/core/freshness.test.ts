import { readdirSync, readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'
import { confidenceOf, hoursSince } from './freshness'
import type { VerificationSource } from './types'

const NOW = new Date('2026-12-09T07:30:00.000Z')
const ago = (h: number) => new Date(NOW.getTime() - h * 3_600_000).toISOString()
const row = (h: number | null, verificationSource: VerificationSource = 'counter_tap') => ({
  lastUpdatedAt: h === null ? null : ago(h),
  verificationSource,
})

describe('confidenceOf (#7, PLAN §6.4)', () => {
  it('T10: 11.9 h from the counter or the outlet sheet is VERIFIED', () => {
    expect(confidenceOf(row(11.9, 'counter_tap'), NOW)).toBe('VERIFIED')
    expect(confidenceOf(row(11.9, 'outlet_sheet'), NOW)).toBe('VERIFIED')
    expect(confidenceOf(row(12, 'counter_tap'), NOW)).toBe('VERIFIED') // boundary: <= 12 h
  })

  it('T11: 12.1 h is ESTIMATED', () => {
    expect(confidenceOf(row(12.1, 'counter_tap'), NOW)).toBe('ESTIMATED')
    expect(confidenceOf(row(12.1, 'outlet_sheet'), NOW)).toBe('ESTIMATED')
    expect(confidenceOf(row(72, 'outlet_sheet'), NOW)).toBe('ESTIMATED') // boundary: <= 72 h
  })

  it('T12: 72.1 h is UNKNOWN; a patient report is never VERIFIED', () => {
    expect(confidenceOf(row(72.1, 'counter_tap'), NOW)).toBe('UNKNOWN')
    expect(confidenceOf(row(1, 'patient_report'), NOW)).toBe('ESTIMATED')
    expect(confidenceOf(row(0, 'patient_report'), NOW)).toBe('ESTIMATED')
    expect(confidenceOf(row(72.1, 'patient_report'), NOW)).toBe('UNKNOWN')
  })

  it('no timestamp or an unreadable timestamp is UNKNOWN', () => {
    expect(confidenceOf(row(null), NOW)).toBe('UNKNOWN')
    expect(confidenceOf({ lastUpdatedAt: 'not a date', verificationSource: 'counter_tap' }, NOW)).toBe('UNKNOWN')
  })

  it('a timestamp a little in the future (clock skew between phones) counts as just now', () => {
    expect(confidenceOf(row(-0.1, 'counter_tap'), NOW)).toBe('VERIFIED')
    expect(hoursSince(ago(-0.1), NOW)).toBe(0)
  })

  it('hoursSince measures from the injected now', () => {
    expect(hoursSince(ago(3), NOW)).toBeCloseTo(3, 6)
    expect(hoursSince(null, NOW)).toBeNull()
    expect(hoursSince(undefined, NOW)).toBeNull()
  })
})

describe('src/core never reads the clock (#7 acceptance)', () => {
  it('has no Date.now() or argument-less new Date() outside tests', () => {
    const dir = fileURLToPath(new URL('.', import.meta.url))
    const offenders = readdirSync(dir)
      .filter((f) => f.endsWith('.ts') && !f.endsWith('.test.ts'))
      .filter((f) => /Date\.now\(|new Date\(\s*\)/.test(readFileSync(`${dir}/${f}`, 'utf-8')))
    expect(offenders).toEqual([])
  })
})
