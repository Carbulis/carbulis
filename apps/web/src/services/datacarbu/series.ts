import { FUELS, type FuelKey } from '../../types/fuel'
import type { Confidence, ForecastResult, SeriesPoint } from '../forecasts/forecast'
import { apiGet } from './client'

const apiName = (k: FuelKey) => FUELS.find((f) => f.key === k)!.apiName

interface ApiHistory { serie: { jour: string; prix_moyen: number; nb_stations: number }[] }
interface ApiForecast {
  tendance: 'up' | 'down' | 'flat'
  confiance: Confidence
  jours_utilises: number
  points: { date_cible: string; prix_prevu: number; prix_bas: number; prix_haut: number }[]
}

/** Prix moyen par jour (national) fourni par l'API ; même forme que la série reconstruite côté navigateur. */
export async function fetchApiSeries(fuel: FuelKey, days: number, signal?: AbortSignal): Promise<SeriesPoint[]> {
  const json = await apiGet<ApiHistory>('/v1/prix/historique', { carburant: apiName(fuel), jours: Math.min(Math.max(days, 2), 90) }, signal)
  return (json.serie ?? [])
    .map((r) => ({ date: String(r.jour).slice(0, 10), value: Number(r.prix_moyen), n: Number(r.nb_stations) }))
    .filter((r) => /^\d{4}-\d{2}-\d{2}$/.test(r.date) && Number.isFinite(r.value))
}

/** Prévision à 7 jours calculée chaque jour par le collecteur (null si l'API n'en a pas, ex. données insuffisantes). */
export async function fetchApiForecast(fuel: FuelKey, signal?: AbortSignal): Promise<ForecastResult | null> {
  let json: ApiForecast
  try {
    json = await apiGet<ApiForecast>('/v1/previsions', { carburant: apiName(fuel) }, signal)
  } catch (e) {
    if ((e as { status?: number }).status === 404) return null
    throw e
  }
  const points = (json.points ?? []).map((p) => ({ date: String(p.date_cible).slice(0, 10), value: p.prix_prevu, low: p.prix_bas, high: p.prix_haut }))
  if (points.length < 7) return null
  const sigma = (points[6].high - points[6].low) / (2 * 1.28 * Math.sqrt(7))
  return { ok: true, points, trend: json.tendance, slopePerDay: 0, confidence: json.confiance, usedPoints: json.jours_utilises, sigma }
}
