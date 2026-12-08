import { beforeEach, describe, expect, it } from 'vitest'
import type { CompositionKey, PlanLine, Product } from '../core/types'
import { useSession } from './session'

// Issue #5. Step machine and session state: docs/PLAN.md §4.2.

function product(id: string, name: string): Product {
  return {
    id,
    name,
    aliases: [],
    kind: 'brand',
    key: `metformin_hcl:500:mg|tablet|SR` as CompositionKey,
    components: [
      { saltId: 'metformin_hcl', saltName: 'Metformin', strengthValue: 500, strengthUnit: 'mg' },
    ],
    dosageForm: 'tablet',
    releaseType: 'SR',
    mrp: null,
    ppu: null,
    priceSource: null,
    priceDate: null,
    dns: false,
    dataStatus: 'demo_unverified',
  }
}

function planLine(rxLineId: string): PlanLine {
  return {
    rxLineId,
    product: product(`p_${rxLineId}`, `Medicine ${rxLineId}`),
    hardStop: false,
    govt: { listed: true, match: 'exact', sources: [], askFor: {
      genericName: 'Metformin', strength: '500 mg', form: 'tablet', release: 'SR', jaProductName: null,
    }, counter: null },
    ja: null,
    private: null,
    status: 'pending',
  }
}

beforeEach(() => {
  useSession.getState().reset()
})

describe('step machine (#5)', () => {
  it('starts at home with an empty, anonymous session', () => {
    const s = useSession.getState()
    expect(s.step).toBe('home')
    expect(s.rxLines).toEqual([])
    expect(s.planLines).toEqual([])
    expect(s.facility).toBeNull()
    expect(s.stockFetchedAt).toBeNull()
  })

  it('moves between steps', () => {
    useSession.getState().setStep('confirm')
    expect(useSession.getState().step).toBe('confirm')
  })
})

describe('rx lines (#5)', () => {
  it('adds a line with nothing chosen, so the patient still taps (human gate 1)', () => {
    const id = useSession.getState().addRxLine('Glycomet 500 SR', [product('p_1', 'Glycomet 500 SR')])
    const line = useSession.getState().rxLines.find((l) => l.id === id)
    expect(line?.rawText).toBe('Glycomet 500 SR')
    expect(line?.candidates).toHaveLength(1)
    expect(line?.chosen).toBeNull()
  })

  it('removes one line and nothing else ("None of these")', () => {
    const a = useSession.getState().addRxLine('Tab Amlopres 5 mg')
    const b = useSession.getState().addRxLine('Tab Telma 40')
    useSession.getState().removeRxLine(a)
    expect(useSession.getState().rxLines.map((l) => l.id)).toEqual([b])
  })

  it('records the candidate the patient taps', () => {
    const id = useSession.getState().addRxLine('Glycomet 500 SR')
    const chosen = product('p_1', 'Glycomet 500 SR')
    useSession.getState().chooseCandidate(id, chosen)
    expect(useSession.getState().rxLines[0]?.chosen).toEqual(chosen)
  })
})

describe('markNotGot (#5)', () => {
  beforeEach(() => {
    useSession.getState().setPlanLines([planLine('a'), planLine('b')])
  })

  it('changes that line status and nothing else', () => {
    const before = useSession.getState().planLines
    useSession.getState().markNotGot('a')
    const after = useSession.getState().planLines

    expect(after[0]?.status).toBe('not_got')
    // Only `status` moved on line a.
    expect({ ...after[0], status: 'pending' }).toEqual(before[0])
    // Line b is untouched, same object.
    expect(after[1]).toBe(before[1])
    expect(after[1]?.status).toBe('pending')
  })

  it('ignores an unknown line', () => {
    const before = useSession.getState().planLines
    useSession.getState().markNotGot('missing')
    expect(useSession.getState().planLines).toBe(before)
  })
})

describe('markGot (#5)', () => {
  beforeEach(() => {
    useSession.getState().setPlanLines([planLine('a')])
  })

  it('records which tier actually supplied the medicine', () => {
    useSession.getState().markGot('a', 'govt_free')
    expect(useSession.getState().planLines[0]?.status).toBe('got_govt')

    useSession.getState().markGot('a', 'jan_aushadhi')
    expect(useSession.getState().planLines[0]?.status).toBe('got_ja')

    useSession.getState().markGot('a', 'private')
    expect(useSession.getState().planLines[0]?.status).toBe('got_private')
  })
})

describe('undoLast (#5)', () => {
  beforeEach(() => {
    useSession.getState().setPlanLines([planLine('a'), planLine('b')])
  })

  it('puts the last tap back', () => {
    useSession.getState().markNotGot('a')
    useSession.getState().undoLast()
    expect(useSession.getState().planLines[0]?.status).toBe('pending')
  })

  it('undoes only the most recent tap', () => {
    useSession.getState().markNotGot('a')
    useSession.getState().markGot('b', 'jan_aushadhi')
    useSession.getState().undoLast()

    expect(useSession.getState().planLines[1]?.status).toBe('pending')
    expect(useSession.getState().planLines[0]?.status).toBe('not_got')
  })

  it('restores the previous status, not just pending', () => {
    useSession.getState().markGot('a', 'govt_free')
    useSession.getState().markNotGot('a')
    useSession.getState().undoLast()
    expect(useSession.getState().planLines[0]?.status).toBe('got_govt')
  })

  it('does nothing when there is no tap to undo', () => {
    const before = useSession.getState().planLines
    useSession.getState().undoLast()
    expect(useSession.getState().planLines).toBe(before)
  })

  it('cannot be used twice for one tap', () => {
    useSession.getState().markNotGot('a')
    useSession.getState().undoLast()
    useSession.getState().undoLast()
    expect(useSession.getState().planLines[0]?.status).toBe('pending')
  })
})

describe('reset (#5)', () => {
  it('clears the prescription but keeps the language', () => {
    const s = useSession.getState()
    s.setLang('en')
    s.addRxLine('Glycomet 500 SR')
    s.setPlanLines([planLine('a')])
    s.setStep('plan')
    s.setStockFetchedAt('2026-12-09T10:00:00Z')

    useSession.getState().reset()

    const after = useSession.getState()
    expect(after.step).toBe('home')
    expect(after.rxLines).toEqual([])
    expect(after.planLines).toEqual([])
    expect(after.stockFetchedAt).toBeNull()
    expect(after.lastTap).toBeNull()
    expect(after.lang).toBe('en')
  })
})
