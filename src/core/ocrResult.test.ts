import { describe, expect, it } from 'vitest'
import { isIllegible, MAX_LINES, sanitizeRxLines, sanitizeStrip } from './ocrResult'

describe('sanitizeRxLines', () => {
  it('keeps text/strength/form, trims, drops empty and non-object lines, nulls placeholder words', () => {
    expect(sanitizeRxLines({ lines: [{ text: '  Telma\n40 ', strength: ' 40 mg ', form: 'None' }, { text: '   ' }, 'x', null, { text: 5 }] })).toEqual([
      { text: 'Telma 40', strength: '40 mg', form: null },
    ])
  })
  it('anything that is not {lines: []} gives []', () => {
    for (const bad of [null, undefined, 'x', 5, {}, { lines: 'x' }, []]) expect(sanitizeRxLines(bad)).toEqual([])
  })
  it('caps the number of lines and the text length', () => {
    const many = { lines: Array.from({ length: 50 }, (_, i) => ({ text: `line ${i} ${'x'.repeat(300)}` })) }
    const out = sanitizeRxLines(many)
    expect(out).toHaveLength(MAX_LINES)
    expect(out[0]!.text.length).toBe(120)
  })
  it('isIllegible marks "?" lines', () => {
    expect(isIllegible({ text: '?', strength: null, form: null })).toBe(true)
    expect(isIllegible({ text: '??', strength: null, form: null })).toBe(true)
    expect(isIllegible({ text: 'Dolo ?', strength: null, form: null })).toBe(false)
  })
})

describe('sanitizeStrip', () => {
  it('five nullable fields; unknown keys dropped; non-objects give all null', () => {
    expect(sanitizeStrip({ product: 'X 500', batchNo: 'B1', manufacturer: 'unknown', extra: 'drop', expDate: 7 })).toEqual({
      product: 'X 500', batchNo: 'B1', manufacturer: null, mfgDate: null, expDate: null,
    })
    expect(sanitizeStrip('nope')).toEqual({ product: null, batchNo: null, manufacturer: null, mfgDate: null, expDate: null })
  })
})
