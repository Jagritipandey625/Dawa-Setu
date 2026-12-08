import { useEffect, useState } from 'react'
import { loadBundle, type Bundle } from '../data'

export interface BundleState {
  bundle: Bundle | null
  error: boolean
}

/** Loads the precached data bundle once. Offline-safe: the files are precached by the service worker. */
export function useBundle(): BundleState {
  const [state, setState] = useState<BundleState>({ bundle: null, error: false })

  useEffect(() => {
    let alive = true
    loadBundle().then(
      (bundle) => {
        if (alive) setState({ bundle, error: false })
      },
      () => {
        if (alive) setState({ bundle: null, error: true })
      },
    )
    return () => {
      alive = false
    }
  }, [])

  return state
}
