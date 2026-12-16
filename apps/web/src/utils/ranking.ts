import type { FuelKey, Station } from '../types/fuel'
import { haversineKm } from './geo'
import { accessibleNow, openState } from './hours'

export type AccessFilter = 'all' | 'open' | 'automate'
export type SortMode = 'price' | 'compromise'

export interface Ranked { station: Station; price: number; updatedAt: string | null; distanceKm: number; fillCost: number }

export interface RankOptions {
  fuel: FuelKey
  origin: { lat: number; lon: number }
  radiusKm: number
  access: AccessFilter
  sort: SortMode
  now?: Date
  /** Plein de référence en litres pour le calcul "compromis" */
  fillLiters?: number
  /** Consommation du véhicule (L/100 km) pour le coût du trajet aller-retour */
  consumption?: number
}

/**
 * Classement réel : uniquement les stations avec prix officiel renseigné ET statut "available"
 * (jamais en rupture temporaire/définitive), dans le rayon, selon le filtre d'accès.
 * "compromise" = coût du plein + carburant consommé pour l'aller-retour.
 */
export function rankStations(stations: Station[], o: RankOptions): Ranked[] {
  const now = o.now ?? new Date()
  const liters = o.fillLiters ?? 40
  const cons = o.consumption ?? 7
  const out: Ranked[] = []
  for (const s of stations) {
    const p = s.prices[o.fuel]
    if (p.status !== 'available' || p.value == null) continue
    const d = haversineKm(o.origin.lat, o.origin.lon, s.lat, s.lon)
    if (d > o.radiusKm) continue
    if (o.access === 'open' && !accessibleNow(s, now)) continue
    if (o.access === 'automate' && !s.automate24) continue
    if (o.access === 'open' && openState(s, now) === 'closed' && !s.automate24) continue
    const detourL = ((2 * d * 1.3) / 100) * cons // 1,3 = facteur route/vol d'oiseau
    out.push({ station: s, price: p.value, updatedAt: p.updatedAt, distanceKm: d, fillCost: liters * p.value + detourL * p.value })
  }
  out.sort(o.sort === 'price' ? (a, b) => a.price - b.price || a.distanceKm - b.distanceKm : (a, b) => a.fillCost - b.fillCost)
  return out
}

export function nationalStats(stations: Station[], fuel: FuelKey) {
  const v = stations.map((s) => s.prices[fuel]).filter((p) => p.status === 'available').map((p) => p.value!).sort((a, b) => a - b)
  if (!v.length) return null
  const avg = v.reduce((a, b) => a + b, 0) / v.length
  return { n: v.length, avg, median: v[Math.floor(v.length / 2)], min: v[0], max: v[v.length - 1], p10: v[Math.floor(v.length * 0.1)] }
}

export function regionalStats(stations: Station[], fuel: FuelKey) {
  const m = new Map<string, number[]>()
  for (const s of stations) {
    const p = s.prices[fuel]
    if (p.status !== 'available') continue
    ;(m.get(s.region) ?? m.set(s.region, []).get(s.region)!).push(p.value!)
  }
  const nat = nationalStats(stations, fuel)
  return [...m.entries()]
    .filter(([, v]) => v.length >= 20)
    .map(([region, v]) => {
      const avg = v.reduce((a, b) => a + b, 0) / v.length
      return { region, n: v.length, avg, min: Math.min(...v), gapToNational: nat ? avg - nat.avg : 0 }
    })
    .sort((a, b) => b.avg - a.avg)
}

export function ruptureStats(stations: Station[], fuel: FuelKey) {
  const byRegion = new Map<string, { temp: number; total: number }>()
  for (const s of stations) {
    const r = byRegion.get(s.region) ?? { temp: 0, total: 0 }
    r.total++
    if (s.prices[fuel].status === 'temporary_out') r.temp++
    byRegion.set(s.region, r)
  }
  return [...byRegion.entries()].map(([region, v]) => ({ region, ...v, rate: v.total ? v.temp / v.total : 0 })).sort((a, b) => b.rate - a.rate)
}
