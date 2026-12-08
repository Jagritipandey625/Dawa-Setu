import { describe, expect, it } from 'vitest'
import {
  MAX_STORED_SIGNALS,
  SIGNALS_STORAGE_KEY,
  aggregate,
  makeSignal,
  readSignals,
  record,
  sanitizeSignals,
  toEvidence,
  type KeyValueStore,
  type SignalCount,
} from './signals'
import type { CompositionKey, PatientSignal } from './types'

const NOW = new Date('2026-12-09T07:30:00.000Z')
const ago = (h: number) => new Date(NOW.getTime() - h * 3_600_000)
const K = 'telmisartan:40:mg|tablet|IR' as CompositionKey
const K2 = 'amlodipine_besilate:5:mg|tablet|IR' as CompositionKey
const FAC = 'govt_osm_way_212503396'

function memoryStore(initial?: string): KeyValueStore & { raw: () => string | null } {
  const m = new Map<string, string>()
  if (initial !== undefined) m.set(SIGNALS_STORAGE_KEY, initial)
  return { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => void m.set(k, v), raw: () => m.get(SIGNALS_STORAGE_KEY) ?? null }
}
const sig = (status: 'got' | 'not_given', hAgo: number, facilityId = FAC, key = K): PatientSignal =>
  makeSignal({ facilityId, key, status, now: ago(hAgo) })

describe('record (#19, T22)', () => {
  it('T22: a Not given tap stores a signal and returns it for the sync queue', () => {
    const store = memoryStore()
    const s = record(store, { facilityId: FAC, key: K, status: 'not_given', now: NOW })
    expect(s).toEqual({ facilityId: FAC, key: K, status: 'not_given', ts: NOW.toISOString(), source: 'patient_tap' })
    expect(readSignals(store)).toEqual([s])
  })

  it('stores exactly the five fields: no location, device or user data (T30)', () => {
    const store = memoryStore()
    // even if a caller passes more, only the five fields are written
    record(store, { facilityId: FAC, key: K, status: 'got', now: NOW, lat: 26.85, lng: 80.92, outletId: 'x', deviceId: 'd' } as never)
    const stored = JSON.parse(store.raw()!) as Record<string, unknown>[]
    expect(Object.keys(stored[0]!).sort()).toEqual(['facilityId', 'key', 'source', 'status', 'ts'])
  })

  it('appends to existing signals, drops ones older than 30 days and keeps the newest 500', () => {
    const store = memoryStore(JSON.stringify([sig('got', 31 * 24), sig('got', 2)]))
    record(store, { facilityId: FAC, key: K, status: 'not_given', now: NOW })
    expect(readSignals(store).map((s) => s.status)).toEqual(['got', 'not_given'])

    const many = Array.from({ length: MAX_STORED_SIGNALS + 20 }, (_, i) => sig('got', 100 - i * 0.1))
    const full = memoryStore(JSON.stringify(many))
    const last = record(full, { facilityId: FAC, key: K, status: 'not_given', now: NOW })
    const kept = readSignals(full)
    expect(kept).toHaveLength(MAX_STORED_SIGNALS)
    expect(kept.at(-1)).toEqual(last)
  })

  it('survives unreadable storage instead of crashing', () => {
    const store = memoryStore('{not json')
    expect(readSignals(store)).toEqual([])
    record(store, { facilityId: FAC, key: K, status: 'got', now: NOW })
    expect(readSignals(store)).toHaveLength(1)
  })

  it('rejects a signal without facility, key or a valid status', () => {
    expect(() => makeSignal({ facilityId: '', key: K, status: 'got', now: NOW })).toThrow(TypeError)
    expect(() => makeSignal({ facilityId: FAC, key: '' as CompositionKey, status: 'got', now: NOW })).toThrow(TypeError)
    expect(() => makeSignal({ facilityId: FAC, key: K, status: 'maybe' as never, now: NOW })).toThrow(TypeError)
  })
})

describe('sanitizeSignals (#19)', () => {
  it('keeps only well-formed signals and strips extra fields', () => {
    const good = sig('got', 1)
    expect(
      sanitizeSignals([
        { ...good, lat: 1 },
        { ...good, status: 'maybe' },
        { ...good, source: 'other' },
        { ...good, ts: 'never' },
        { ...good, facilityId: '' },
        null,
        42,
      ]),
    ).toEqual([good])
    expect(sanitizeSignals({ not: 'an array' })).toEqual([])
  })
})

describe('toEvidence (#19 → #39)', () => {
  it('turns taps at one outlet for one key into patient-report evidence, newest first', () => {
    const signals = [sig('not_given', 5), sig('got', 1), sig('got', 2, 'other_facility'), sig('got', 3, FAC, K2)]
    expect(toEvidence(signals, FAC, K)).toEqual([
      { status: 'in_stock', ts: ago(1).toISOString(), verificationSource: 'patient_report' },
      { status: 'out_of_stock', ts: ago(5).toISOString(), verificationSource: 'patient_report' },
    ])
  })
})

describe('aggregate (#19, T22)', () => {
  it('counts Got it / Not given per facility and key, most Not given first', () => {
    const seed = [sig('not_given', 30), sig('not_given', 20), sig('got', 10), sig('got', 5, FAC, K2)]
    const rows = aggregate(seed, [], [], NOW)
    expect(rows).toEqual([
      { facilityId: FAC, key: K, notGiven: 2, got: 1, last: ago(10).toISOString() },
      { facilityId: FAC, key: K2, notGiven: 0, got: 1, last: ago(5).toISOString() },
    ])
  })

  it('T22: old signals drop out of the window', () => {
    const seed = [sig('not_given', 7 * 24 + 1), sig('not_given', 7 * 24 - 1)]
    expect(aggregate(seed, [], [], NOW)[0]).toMatchObject({ notGiven: 1 })
    expect(aggregate(seed, [], [], NOW, 14)[0]).toMatchObject({ notGiven: 2 })
    expect(aggregate([sig('got', 7 * 24 + 1)], [], [], NOW)).toEqual([])
  })

  it('adds seed + unsynced local taps + server counts, keeping the newest time', () => {
    const remote: SignalCount[] = [{ facilityId: FAC, key: K, notGiven: 4, got: 1, last: ago(3).toISOString() }]
    const rows = aggregate([sig('not_given', 30)], [sig('not_given', 0.5)], remote, NOW)
    expect(rows).toEqual([{ facilityId: FAC, key: K, notGiven: 6, got: 1, last: ago(0.5).toISOString() }])
  })

  it('ignores signals far in the future but tolerates a little clock skew', () => {
    expect(aggregate([sig('got', -0.5)], [], [], NOW)).toHaveLength(1)
    expect(aggregate([sig('got', -3)], [], [], NOW)).toEqual([])
  })

  it('orders ties by newest, then by id, so the radar list is stable', () => {
    const rows = aggregate([sig('not_given', 9, 'b'), sig('not_given', 2, 'c'), sig('not_given', 9, 'a')], [], [], NOW)
    expect(rows.map((r) => r.facilityId)).toEqual(['c', 'a', 'b'])
  })
})
