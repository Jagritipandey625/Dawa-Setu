import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'
import { formatDistance, haversineKm, mapsUrl } from './geo'
import type { Outlet } from './types'

describe('haversineKm (#7, PLAN §6.7)', () => {
  it('is 0 for the same point and symmetric', () => {
    const a = { lat: 26.85, lng: 80.95 }
    const b = { lat: 26.9, lng: 80.99 }
    expect(haversineKm(a, a)).toBe(0)
    expect(haversineKm(a, b)).toBeCloseTo(haversineKm(b, a), 10)
  })

  it('gives ~111.2 km for one degree along the equator', () => {
    expect(haversineKm({ lat: 0, lng: 0 }, { lat: 0, lng: 1 })).toBeCloseTo(111.19, 1)
  })

  it('KGMU to Balrampur Hospital (real outlets.json coordinates) is about 1.5 km', () => {
    const path = fileURLToPath(new URL('../../public/data/outlets.json', import.meta.url))
    const outlets = (JSON.parse(readFileSync(path, 'utf-8')) as { outlets: Outlet[] }).outlets
    const kgmu = outlets.find((o) => o.id === 'govt_osm_way_212500773')!
    const balrampur = outlets.find((o) => o.id === 'govt_osm_way_212503396')!
    const km = haversineKm(kgmu, balrampur)
    expect(km).toBeGreaterThan(1.3)
    expect(km).toBeLessThan(1.7)
  })
})

describe('mapsUrl (#7)', () => {
  it('builds a Google Maps directions link', () => {
    expect(mapsUrl(26.8572923, 80.9259393)).toBe('https://www.google.com/maps/dir/?api=1&destination=26.8572923,80.9259393')
  })
})

describe('formatDistance (#7)', () => {
  it('says "about X km" in whole km when the location is only known to within more than 1 km', () => {
    expect(formatDistance(3.6, 2.5)).toEqual({ value: 4, unit: 'km', approximate: true })
    expect(formatDistance(0.2, 1.5)).toEqual({ value: 1, unit: 'km', approximate: true }) // never "about 0 km"
  })

  it('gives one decimal below 10 km and whole km from 10 km for precise locations', () => {
    expect(formatDistance(1.46, 0.2)).toEqual({ value: 1.5, unit: 'km', approximate: false })
    expect(formatDistance(12.4, 1)).toEqual({ value: 12, unit: 'km', approximate: false }) // 1 km accuracy is precise
  })

  it('returns null when there is no usable distance', () => {
    expect(formatDistance(null, 0.2)).toBeNull()
    expect(formatDistance(Number.NaN, 0.2)).toBeNull()
    expect(formatDistance(-1, 0.2)).toBeNull()
  })
})
