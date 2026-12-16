import type { Station } from '../../types/fuel'
import type { Confidence } from '../../services/forecasts/forecast'

/** Lieu choisi par le conducteur : sert aux prix actuels autour de lui (la prévision reste nationale). */
export interface Zone { label: string; lat: number; lon: number }
export interface Suggestion { key: string; title: string; sub: string; zone: Zone }

/** Minuscules sans accents : « Évian » et « evian » se valent. */
export const norm = (t: string) => t.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().trim()

/** La zone mémorisée vient du navigateur : on ne la croit que si elle a la bonne forme. */
export const isZone = (v: unknown): v is Zone => {
  if (typeof v !== 'object' || v === null) return false
  const z = v as Record<string, unknown>
  return typeof z.label === 'string' && z.label.length > 0 && Number.isFinite(z.lat) && Number.isFinite(z.lon)
}

export interface IndexedStation { s: Station; city: string; address: string }
/** À calculer une seule fois par relevé : évite de normaliser ~10 000 stations à chaque frappe. */
export const indexStations = (stations: Station[]): IndexedStation[] => stations.map((s) => ({ s, city: norm(s.city), address: norm(s.address) }))

export function searchPlaces(index: IndexedStation[], query: string, maxCities = 5, maxStreets = 3): Suggestion[] {
  const n = norm(query)
  if (n.length < 2) return []
  const cities = new Map<string, { rank: number; count: number; lat: number; lon: number; title: string; sub: string; key: string }>()
  const streets: Suggestion[] = []
  for (const { s, city, address } of index) {
    const rank = city.startsWith(n) ? 0 : city.includes(n) || s.postcode.startsWith(n) ? 1 : -1
    if (rank >= 0) {
      const key = `${s.city}|${s.department}`
      const prev = cities.get(key)
      if (prev) { prev.count++; prev.lat += s.lat; prev.lon += s.lon }
      else cities.set(key, { key, rank, count: 1, lat: s.lat, lon: s.lon, title: s.city, sub: `${s.department} · ${s.region}` })
    } else if (streets.length < maxStreets && address.includes(n)) {
      streets.push({ key: s.id, title: s.address, sub: `${s.city} · ${s.region}`, zone: { label: `${s.address}, ${s.city}`, lat: s.lat, lon: s.lon } })
    }
  }
  const top = [...cities.values()]
    .sort((a, b) => a.rank - b.rank || b.count - a.count)
    .slice(0, maxCities)
    .map((c): Suggestion => ({ key: c.key, title: c.title, sub: c.sub, zone: { label: c.title, lat: c.lat / c.count, lon: c.lon / c.count } }))
  return [...top, ...streets]
}

export type Trend = 'up' | 'down' | 'flat'
export interface Verdict { tone: Trend; title: string; text: string; cautious: boolean }

/** Le conseil est atténué quand la fiabilité est faible : on décrit la tendance sans recommander. */
export function verdictFor(trend: Trend, confidence: Confidence): Verdict {
  const cautious = confidence === 'low'
  const text = { up: "Tendance nationale à la hausse d'ici 7 jours.", down: "Tendance nationale à la baisse d'ici 7 jours.", flat: 'Tendance nationale stable cette semaine.' }[trend]
  const title = cautious
    ? { up: 'Tendance à la hausse', down: 'Tendance à la baisse', flat: 'Tendance stable' }[trend]
    : { up: 'Plutôt maintenant', down: 'Plutôt patienter', flat: 'Pas d’urgence' }[trend]
  return { tone: trend, title, text, cautious }
}

/** Écart de coût d'un plein, arrondi au centime : jamais de « +0,00 € ». */
export function tankChange(deltaPerLiter: number, liters: number): { direction: 'same' | 'more' | 'less'; euros: number } {
  const cents = Math.round(Math.abs(deltaPerLiter * liters) * 100)
  if (cents === 0) return { direction: 'same', euros: 0 }
  return { direction: deltaPerLiter > 0 ? 'more' : 'less', euros: cents / 100 }
}
