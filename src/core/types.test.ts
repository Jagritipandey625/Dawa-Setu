import { describe, expect, it } from 'vitest'
import { CASCADE } from './types'

describe('CASCADE', () => {
  it('is the fixed order: government free, then Jan Aushadhi, then private', () => {
    expect(CASCADE).toEqual(['govt_free', 'jan_aushadhi', 'private'])
  })
})
