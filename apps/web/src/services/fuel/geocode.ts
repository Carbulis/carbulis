/** Géocodage : Géoplateforme IGN (data.geopf.fr/geocodage) — API publique, sans clé, CORS ouvert. */
export interface Place { label: string; lat: number; lon: number }
export async function geocode(q: string, signal?: AbortSignal): Promise<Place[]> {
  const res = await fetch(`https://data.geopf.fr/geocodage/search/?q=${encodeURIComponent(q)}&limit=5`, { signal })
  if (!res.ok) throw new Error(`Recherche d'adresse indisponible (HTTP ${res.status}).`)
  const j = await res.json()
  return (j.features ?? []).map((f: { geometry: { coordinates: [number, number] }; properties: { label: string } }) => ({
    label: f.properties.label, lon: f.geometry.coordinates[0], lat: f.geometry.coordinates[1],
  }))
}
