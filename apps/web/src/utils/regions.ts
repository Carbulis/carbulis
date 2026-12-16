import type { Station } from '../types/fuel'
export function regionCentroid(stations: Station[], region: string) {
  const l = stations.filter((s) => s.region === region)
  if (!l.length) return null
  return { lat: l.reduce((a, s) => a + s.lat, 0) / l.length, lon: l.reduce((a, s) => a + s.lon, 0) / l.length }
}
