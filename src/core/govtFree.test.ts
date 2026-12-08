import { describe, expect, it } from 'vitest'
import { counterSlip, listedFree, type FreeListEntryLike, type FreeLists } from './govtFree'
import type { CompositionKey, FacilityLevel, Product, SourceRef } from './types'

const NLEM: SourceRef = { id: 'nlem_2022', label: 'NLEM 2022', date: '2022-09' }
const AAM: SourceRef = { id: 'nhsrc_aam_phc_eml', label: 'AAM-PHC EML', date: null }
const entry = (level: FacilityLevel, match: 'exact' | 'molecule_form' = 'exact', sourceRef = NLEM): FreeListEntryLike => ({ level, match, sourceRef })

const K_TELMI = 'telmisartan:40:mg|tablet|IR' as CompositionKey
const K_DH_ONLY = 'carvedilol:6.25:mg|tablet|IR' as CompositionKey
const K_COMBO = 'hydrochlorothiazide:12.5:mg+telmisartan:40:mg|tablet|IR' as CompositionKey
const K_ATEN = 'atenolol:50:mg|tablet|IR' as CompositionKey

const freeLists: FreeLists = new Map<string, FreeListEntryLike[]>([
  [K_TELMI, [entry('PHC'), entry('PHC', 'exact', AAM), entry('CHC'), entry('DH'), entry('MC')]],
  [K_DH_ONLY, [entry('DH'), entry('MC')]],
  ['atenolol|tablet|IR', [entry('PHC', 'molecule_form')]],
])

function product(p: Partial<Product> & Pick<Product, 'id' | 'name' | 'kind' | 'key'>): Product {
  return {
    aliases: [], components: [], dosageForm: 'tablet', releaseType: 'IR', mrp: null, ppu: null, priceSource: null,
    priceDate: null, dns: false, dataStatus: 'demo_unverified', ...p,
  }
}
const telma = product({
  id: 'p_1', name: 'Telma 40 Tablet', kind: 'brand', key: K_TELMI,
  components: [{ saltId: 'telmisartan', saltName: 'Telmisartan', strengthValue: 40, strengthUnit: 'mg' }],
})
const jaTelmi = product({ id: 'p_74', name: 'Telmisartan Tablets IP 40mg', kind: 'ja', key: K_TELMI, components: telma.components })
const byKey = new Map<CompositionKey, Product[]>([[K_TELMI, [jaTelmi, telma]]])

describe('listedFree (#11, PLAN §6.3)', () => {
  it('lists an exact key at its level with each source once', () => {
    expect(listedFree(K_TELMI, 'CHC', freeLists)).toEqual({ listed: true, match: 'exact', sources: [NLEM] })
    expect(listedFree(K_TELMI, 'PHC', freeLists).sources).toEqual([NLEM, AAM])
  })

  it('T20: a key listed only at DH is NOT listed at a PHC', () => {
    expect(listedFree(K_DH_ONLY, 'PHC', freeLists)).toEqual({ listed: false, match: null, sources: [] })
    expect(listedFree(K_DH_ONLY, 'DH', freeLists).listed).toBe(true)
  })

  it('a list row without strength gives a molecule_form match (single component only)', () => {
    expect(listedFree(K_ATEN, 'PHC', freeLists)).toEqual({ listed: true, match: 'molecule_form', sources: [NLEM] })
    expect(listedFree(K_ATEN, 'CHC', freeLists).listed).toBe(false)
    expect(listedFree(K_COMBO, 'PHC', freeLists).listed).toBe(false)
  })

  it('an unknown composition (null key) is never listed; nothing is listed at a sub-centre here', () => {
    expect(listedFree(null, 'PHC', freeLists).listed).toBe(false)
    expect(listedFree(K_TELMI, 'SC', freeLists).listed).toBe(false)
  })
})

describe('counterSlip (#11)', () => {
  it('T19: a brand gets the generic to ask for: salt + strength + form + release, and the same-key JA name', () => {
    expect(counterSlip(telma, byKey)).toEqual({
      genericName: 'Telmisartan', strength: '40 mg', form: 'tablet', release: 'IR', jaProductName: 'Telmisartan Tablets IP 40mg',
    })
  })

  it('joins combinations and leaves jaProductName null when no JA product has the key', () => {
    const combo = product({
      id: 'p_2', name: 'Telma H Tablet', kind: 'brand', key: K_COMBO,
      components: [
        { saltId: 'hydrochlorothiazide', saltName: 'Hydrochlorothiazide', strengthValue: 12.5, strengthUnit: 'mg' },
        { saltId: 'telmisartan', saltName: 'Telmisartan', strengthValue: 40, strengthUnit: 'mg' },
      ],
    })
    expect(counterSlip(combo, byKey)).toMatchObject({ genericName: 'Hydrochlorothiazide + Telmisartan', strength: '12.5 mg + 40 mg', jaProductName: null })
  })

  it('do-not-substitute: asks for the exact prescribed medicine, no JA name', () => {
    const thyronorm = product({
      id: 'p_3', name: 'Thyronorm 50mcg Tablet', kind: 'brand', key: 'levothyroxine_sodium:50:mcg|tablet|IR' as CompositionKey, dns: true,
      components: [{ saltId: 'levothyroxine_sodium', saltName: 'Levothyroxine Sodium', strengthValue: 50, strengthUnit: 'mcg' }],
    })
    expect(counterSlip(thyronorm, byKey)).toEqual({ genericName: 'Thyronorm 50mcg Tablet', strength: '50 mcg', form: 'tablet', release: 'IR', jaProductName: null })
  })

  it('unknown composition (no key): the prescribed name only, strength null if any part is unknown', () => {
    const unknown = product({
      id: 'p_4', name: 'Mystery Syrup', kind: 'brand', key: null, dosageForm: 'syrup',
      components: [{ saltId: 'x', saltName: 'X', strengthValue: null, strengthUnit: null }],
    })
    expect(counterSlip(unknown, byKey)).toEqual({ genericName: 'Mystery Syrup', strength: null, form: 'syrup', release: 'IR', jaProductName: null })
  })
})
