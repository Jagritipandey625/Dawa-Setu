import { describe, expect, it } from 'vitest'
import { fileURLToPath } from 'node:url'
import { existsSync } from 'node:fs'

// Issue #1 smoke test: the test runner, TS and the data inputs are wired up.
describe('setup (#1)', () => {
  it('runs vitest with TypeScript', () => {
    const add = (a: number, b: number): number => a + b
    expect(add(2, 3)).toBe(5)
  })

  it('has the data inputs from docs/PLAN.md §5.1', () => {
    for (const f of ['data/mvp/products.json.gz', 'data/mvp/compositions.json', 'data/mvp/safety.json', 'data/salts.json']) {
      expect(existsSync(fileURLToPath(new URL(`../../${f}`, import.meta.url))), f).toBe(true)
    }
  })
})
