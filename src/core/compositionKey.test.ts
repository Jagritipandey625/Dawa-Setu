import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { gunzipSync } from 'node:zlib'
import { describe, expect, it } from 'vitest'
import { buildKey, sameComposition, trimScale } from './compositionKey'
import type { CompositionKey } from './types'

const comp = (saltId: string, strengthValue: number | null, strengthUnit: string | null = 'mg') => ({
  saltId,
  strengthValue,
  strengthUnit,
})
const tab = (components: ReturnType<typeof comp>[], releaseType: string | null = 'IR', dosageForm: string | null = 'tablet') => ({
  components,
  dosageForm,
  releaseType,
})

describe('trimScale (#6)', () => {
  it('writes strengths like the Python builder', () => {
    expect(trimScale(5.0)).toBe('5')
    expect(trimScale(0.5)).toBe('0.5')
    expect(trimScale(2.5)).toBe('2.5')
    expect(trimScale(0.25)).toBe('0.25')
    expect(trimScale(600000)).toBe('600000')
    expect(trimScale(0.12345)).toBe('0.1235') // rounded to 4 places
    expect(trimScale(0.1 + 0.2)).toBe('0.3') // float noise removed
  })
})

describe('buildKey (#6, PLAN §6.1)', () => {
  it('builds the documented key format', () => {
    expect(buildKey(tab([comp('amlodipine_besilate', 5)]))).toBe('amlodipine_besilate:5:mg|tablet|IR')
  })

  it('T1: metformin 500 IR and 500 SR get different keys and are not alternatives', () => {
    const ir = buildKey(tab([comp('metformin_hcl', 500)], 'IR'))
    const sr = buildKey(tab([comp('metformin_hcl', 500)], 'SR'))
    expect(ir).not.toBe(sr)
    expect(sameComposition(ir, sr)).toBe(false)
  })

  it('T2: amlodipine 5 mg and 10 mg get different keys', () => {
    expect(buildKey(tab([comp('amlodipine_besilate', 5)]))).not.toBe(buildKey(tab([comp('amlodipine_besilate', 10)])))
  })

  it('T3: metoprolol succinate and tartrate (different salts) get different keys', () => {
    expect(buildKey(tab([comp('metoprolol_succinate', 50)], 'ER'))).not.toBe(buildKey(tab([comp('metoprolol_tartrate', 50)], 'ER')))
  })

  it('T4: a combination with one strength different gets a different key', () => {
    const a = buildKey(tab([comp('telmisartan', 40), comp('hydrochlorothiazide', 12.5)]))
    const b = buildKey(tab([comp('telmisartan', 40), comp('hydrochlorothiazide', 25)]))
    expect(a).not.toBe(b)
  })

  it('T5: the same combination in a different order gets the same key', () => {
    const a = buildKey(tab([comp('telmisartan', 40), comp('hydrochlorothiazide', 12.5)]))
    const b = buildKey(tab([comp('hydrochlorothiazide', 12.5), comp('telmisartan', 40)]))
    expect(a).toBe('hydrochlorothiazide:12.5:mg+telmisartan:40:mg|tablet|IR')
    expect(b).toBe(a)
  })

  it('T6: any unknown part gives no key', () => {
    expect(buildKey(tab([comp('paracetamol', null)]))).toBeNull() // strength
    expect(buildKey(tab([comp('paracetamol', 500, null)]))).toBeNull() // unit
    expect(buildKey(tab([comp('paracetamol', 500, '')]))).toBeNull() // empty unit
    expect(buildKey(tab([comp('', 500)]))).toBeNull() // salt
    expect(buildKey(tab([comp('paracetamol', Number.NaN)]))).toBeNull() // not a number
    expect(buildKey(tab([comp('paracetamol', 500)], null))).toBeNull() // release
    expect(buildKey(tab([comp('paracetamol', 500)], ''))).toBeNull() // release blank (plain must be 'IR')
    expect(buildKey(tab([comp('paracetamol', 500)], 'IR', null))).toBeNull() // form
    expect(buildKey(tab([]))).toBeNull() // no components
    expect(buildKey({ components: null, dosageForm: 'tablet', releaseType: 'IR' })).toBeNull()
    // one unknown component spoils the whole combination
    expect(buildKey(tab([comp('telmisartan', 40), comp('hydrochlorothiazide', null)]))).toBeNull()
  })

  it('T8: a product with no key is never an alternative (not even to another product with no key)', () => {
    const k = buildKey(tab([comp('paracetamol', 500)]))
    expect(sameComposition(null, null)).toBe(false)
    expect(sameComposition(k, null)).toBe(false)
    expect(sameComposition(null, k)).toBe(false)
    expect(sameComposition(undefined, k)).toBe(false)
    expect(sameComposition(k, k)).toBe(true)
    expect(sameComposition(k, 'paracetamol:500:mg|tablet|IR' as CompositionKey)).toBe(true)
  })
})

describe('buildKey matches the Python builder on the real product list (#6)', () => {
  type SrcProduct = {
    id: string
    composition_key: string | null
    dosage_form: string | null
    release_type: string | null
    components: { salt_id: string; strength_value: number | null; strength_unit: string | null }[]
  }
  const path = fileURLToPath(new URL('../../data/mvp/products.json.gz', import.meta.url))
  const products = (JSON.parse(gunzipSync(readFileSync(path)).toString('utf-8')) as { products: SrcProduct[] }).products

  it('rebuilds every stored key byte for byte', () => {
    const mismatches = products.filter(
      (p) =>
        buildKey({
          components: p.components.map((c) => ({ saltId: c.salt_id, strengthValue: c.strength_value, strengthUnit: c.strength_unit })),
          dosageForm: p.dosage_form,
          releaseType: p.release_type,
        }) !== p.composition_key,
    )
    expect(products.length).toBeGreaterThan(30_000)
    expect(mismatches.map((p) => p.id).slice(0, 5)).toEqual([])
  })
})
