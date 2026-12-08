import { beforeAll, describe, expect, it } from 'vitest'

// Issue #5 acceptance: a page refresh keeps the session.
// localStorage is installed before the store module loads, so zustand's persist
// middleware uses it exactly as a browser would.

const fakeStorage = new Map<string, string>()

beforeAll(() => {
  Object.defineProperty(globalThis, 'localStorage', {
    configurable: true,
    value: {
      getItem: (key: string) => fakeStorage.get(key) ?? null,
      setItem: (key: string, value: string) => void fakeStorage.set(key, value),
      removeItem: (key: string) => void fakeStorage.delete(key),
    },
  })
})

describe('session persistence (#5)', () => {
  it('saves the session under ds.session so a refresh restores it', async () => {
    const { useSession } = await import('./session')

    useSession.getState().setStep('plan')
    const id = useSession.getState().addRxLine('Glycomet 500 SR')

    const raw = fakeStorage.get('ds.session')
    expect(raw, 'nothing was written to localStorage').toBeTruthy()

    const saved = JSON.parse(raw as string) as { state: Record<string, unknown> }
    expect(saved.state.step).toBe('plan')
    expect(saved.state.rxLines).toHaveLength(1)
    expect(id).toBeTruthy()
  })

  it('stores only session fields — nothing that identifies a patient', async () => {
    const { useSession } = await import('./session')
    useSession.getState().setStep('slip')

    const saved = JSON.parse(fakeStorage.get('ds.session') as string) as {
      state: Record<string, unknown>
    }

    // The patient is anonymous (CLAUDE.md §2): no name, phone, id or login, ever.
    expect(Object.keys(saved.state).sort()).toEqual(
      ['facility', 'lang', 'lastTap', 'planLines', 'rxLines', 'step', 'stockFetchedAt', 'userLocation'].sort(),
    )
  })

  it('clears the prescription from storage on reset', async () => {
    const { useSession } = await import('./session')
    useSession.getState().addRxLine('Telma 40')
    useSession.getState().reset()

    const saved = JSON.parse(fakeStorage.get('ds.session') as string) as {
      state: Record<string, unknown>
    }
    expect(saved.state.rxLines).toEqual([])
    expect(saved.state.step).toBe('home')
  })
})
