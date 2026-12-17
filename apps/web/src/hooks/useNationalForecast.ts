import { useMemo } from 'react'
import type { FuelKey } from '../types/fuel'
import { useAsync } from './useAsync'
import { fetchUpdateSeries } from '../services/fuel/history'
import { apiEnabled } from '../services/datacarbu/client'
import { fetchApiForecast } from '../services/datacarbu/series'
import { forecast7, MIN_N_PER_DAY } from '../services/forecasts/forecast'

/**
 * Prévision nationale à 7 jours : API DATACarbu si elle répond, sinon calcul local sur la série officielle.
 * Pendant le rechargement (changement de carburant, nouvel essai), aucune donnée de l'ancien carburant n'est renvoyée.
 */
export function useNationalForecast(fuel: FuelKey, attempt = 0) {
  const series = useAsync(() => fetchUpdateSeries(fuel, 30), [fuel, attempt])
  const apiFc = useAsync(() => (apiEnabled ? fetchApiForecast(fuel).catch(() => null) : Promise.resolve(null)), [fuel, attempt])
  const loading = series.loading || apiFc.loading
  const fc = useMemo(() => (loading ? null : apiFc.data ?? (series.data ? forecast7(series.data) : null)), [loading, apiFc.data, series.data])
  const hist = useMemo(() => (loading ? [] : (series.data ?? []).filter((p) => p.n >= MIN_N_PER_DAY).slice(-14)), [loading, series.data])
  return { fc, hist, last: hist.at(-1), loading, error: loading ? null : series.error }
}
