import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { loadStations, REFRESH_MS } from '../services/fuel/stations'
import type { StationsSnapshot } from '../types/fuel'

interface Ctx {
  snapshot: StationsSnapshot | null
  loading: boolean
  error: string | null
  /** Dernier chargement échoué mais des données antérieures restent affichées */
  stale: boolean
  refresh: () => Promise<void>
}
const C = createContext<Ctx | null>(null)

export function StationsProvider({ children }: { children: ReactNode }) {
  const [snapshot, setSnapshot] = useState<StationsSnapshot | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const alive = useRef(true)

  const run = useCallback(async (force: boolean) => {
    setLoading(true)
    try {
      const s = await loadStations(force)
      if (!alive.current) return
      setSnapshot(s); setError(null)
    } catch (e) {
      if (!alive.current) return
      setError((e as Error).message || 'Erreur inconnue lors de la récupération des prix officiels.')
    } finally {
      if (alive.current) setLoading(false)
    }
  }, [])

  useEffect(() => {
    alive.current = true
    void run(false)
    const t = setInterval(() => void run(true), REFRESH_MS)
    return () => { alive.current = false; clearInterval(t) }
  }, [run])

  const value = useMemo<Ctx>(() => ({ snapshot, loading, error, stale: !!error && !!snapshot, refresh: () => run(true) }), [snapshot, loading, error, run])
  return <C.Provider value={value}>{children}</C.Provider>
}

export function useStations() {
  const v = useContext(C)
  if (!v) throw new Error('useStations hors StationsProvider')
  return v
}
