import { useEffect, useState, type DependencyList } from 'react'
export function useAsync<T>(fn: () => Promise<T>, deps: DependencyList) {
  const [state, set] = useState<{ data: T | null; error: string | null; loading: boolean }>({ data: null, error: null, loading: true })
  useEffect(() => {
    let alive = true
    set((s) => ({ ...s, loading: true, error: null }))
    fn().then((data) => alive && set({ data, error: null, loading: false }), (e: Error) => alive && set({ data: null, error: e.message || 'Erreur inconnue', loading: false }))
    return () => { alive = false }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps)
  return state
}
