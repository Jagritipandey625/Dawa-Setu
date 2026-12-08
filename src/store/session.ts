import { create } from 'zustand'
import { createJSONStorage, persist } from 'zustand/middleware'
import type { Outlet, PlanLine, Product, RxLine, Tier } from '../core/types'
import { getLang, setLang as saveLang, type Lang } from '../i18n/strings'

/**
 * Session store + step machine (issue #5). Shared file: coordinate before changing its shape.
 *
 * The patient is anonymous (CLAUDE.md §2): nothing here identifies a person, and the whole
 * session lives in this device's localStorage. There is no router — `App.tsx` switches on
 * `step`, and only the side screens use hash routes.
 */

export const STEPS = ['home', 'capture', 'confirm', 'plan', 'slip', 'replan', 'summary'] as const
export type Step = (typeof STEPS)[number]

/** Coarse location used only for distances; never stored on any server. */
export interface UserLocation {
  lat: number
  lng: number
}

export type LineStatus = PlanLine['status']

/** Tier -> the status a Got it tap sets. */
const GOT_STATUS: Record<Tier, LineStatus> = {
  govt_free: 'got_govt',
  jan_aushadhi: 'got_ja',
  private: 'got_private',
}

/** Enough to put one Got it / Not given tap back (PLAN §8: every tap is reversible). */
interface LastTap {
  rxLineId: string
  previous: LineStatus
}

export interface SessionData {
  step: Step
  facility: Outlet | null
  userLocation: UserLocation | null
  rxLines: RxLine[]
  planLines: PlanLine[]
  /** Time of the last successful live stock refresh; null until one succeeds. */
  stockFetchedAt: string | null
  lang: Lang
  lastTap: LastTap | null
}

export interface SessionState extends SessionData {
  setStep: (step: Step) => void
  setLang: (lang: Lang) => void
  setFacility: (facility: Outlet | null) => void
  setUserLocation: (location: UserLocation | null) => void
  setPlanLines: (lines: PlanLine[]) => void
  setStockFetchedAt: (iso: string | null) => void
  addRxLine: (rawText: string, candidates?: Product[]) => string
  chooseCandidate: (rxLineId: string, product: Product) => void
  /** "None of these" / "Remove": drops one prescription line (and its plan line, if any). */
  removeRxLine: (rxLineId: string) => void
  markGot: (rxLineId: string, tier: Tier) => void
  markNotGot: (rxLineId: string) => void
  undoLast: () => void
  reset: () => void
}

const INITIAL: SessionData = {
  step: 'home',
  facility: null,
  userLocation: null,
  rxLines: [],
  planLines: [],
  stockFetchedAt: null,
  lang: getLang(),
  lastTap: null,
}

let fallbackId = 0
function newId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID()
  }
  fallbackId += 1
  return `rx_${fallbackId}`
}

/** Vitest runs in node, where there is no localStorage; the session simply does not persist there. */
const memory = new Map<string, string>()
const storage = createJSONStorage<SessionData>(() =>
  typeof localStorage === 'undefined'
    ? {
        getItem: (name) => memory.get(name) ?? null,
        setItem: (name, value) => void memory.set(name, value),
        removeItem: (name) => void memory.delete(name),
      }
    : localStorage,
)

/** Sets one plan line's status and remembers the previous one, changing nothing else. */
function setStatus(state: SessionState, rxLineId: string, status: LineStatus): Partial<SessionState> {
  const line = state.planLines.find((l) => l.rxLineId === rxLineId)
  if (!line || line.status === status) return {}
  return {
    planLines: state.planLines.map((l) => (l.rxLineId === rxLineId ? { ...l, status } : l)),
    lastTap: { rxLineId, previous: line.status },
  }
}

export const useSession = create<SessionState>()(
  persist(
    (set, get) => ({
      ...INITIAL,

      setStep: (step) => set({ step }),
      // One source of truth: t()'s default language (localStorage['ds.lang']) follows the store.
      setLang: (lang) => {
        saveLang(lang)
        set({ lang })
      },
      setFacility: (facility) => set({ facility }),
      setUserLocation: (userLocation) => set({ userLocation }),
      setPlanLines: (planLines) => set({ planLines }),
      setStockFetchedAt: (stockFetchedAt) => set({ stockFetchedAt }),

      addRxLine: (rawText, candidates = []) => {
        const id = newId()
        // `chosen` stays null: the patient taps the medicine themselves (human gate 1).
        set({ rxLines: [...get().rxLines, { id, rawText, candidates, chosen: null }] })
        return id
      },

      chooseCandidate: (rxLineId, product) =>
        set({
          rxLines: get().rxLines.map((l) => (l.id === rxLineId ? { ...l, chosen: product } : l)),
        }),

      removeRxLine: (rxLineId) =>
        set((state) => ({
          rxLines: state.rxLines.filter((l) => l.id !== rxLineId),
          planLines: state.planLines.filter((l) => l.rxLineId !== rxLineId),
          lastTap: state.lastTap?.rxLineId === rxLineId ? null : state.lastTap,
        })),

      markGot: (rxLineId, tier) => set((state) => setStatus(state, rxLineId, GOT_STATUS[tier])),
      markNotGot: (rxLineId) => set((state) => setStatus(state, rxLineId, 'not_got')),

      undoLast: () =>
        set((state) => {
          const tap = state.lastTap
          if (!tap) return {}
          return {
            planLines: state.planLines.map((l) =>
              l.rxLineId === tap.rxLineId ? { ...l, status: tap.previous } : l,
            ),
            lastTap: null,
          }
        }),

      /** "New prescription": forget everything except the language the patient picked. */
      reset: () => set({ ...INITIAL, lang: get().lang }),
    }),
    {
      name: 'ds.session',
      storage,
      partialize: (state): SessionData => ({
        step: state.step,
        facility: state.facility,
        userLocation: state.userLocation,
        rxLines: state.rxLines,
        planLines: state.planLines,
        stockFetchedAt: state.stockFetchedAt,
        lang: state.lang,
        lastTap: state.lastTap,
      }),
    },
  ),
)
