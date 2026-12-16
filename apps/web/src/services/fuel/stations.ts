import { DS_INSTANT, odsExport } from '../api/ods'
import { FUELS, type FuelKey, type FuelPrice, type Station, type StationsSnapshot } from '../../types/fuel'

type Raw = Record<string, unknown>

const SELECT = [
  'id', 'adresse', 'cp', 'ville', 'region', 'code_region', 'departement', 'geom',
  'horaires', 'horaires_automate_24_24',
  'carburants_rupture_temporaire', 'carburants_rupture_definitive',
  ...FUELS.flatMap((f) => [`${f.key}_prix`, `${f.key}_maj`]),
].join(',')

const splitList = (v: unknown): string[] =>
  typeof v === 'string' ? v.split(/[;,]/).map((s) => s.trim().toLowerCase()).filter(Boolean) : []

export function normalizeStation(r: Raw): Station | null {
  const geom = r.geom as { lat?: number; lon?: number } | null
  if (!geom || typeof geom.lat !== 'number' || typeof geom.lon !== 'number') return null
  if (geom.lat < 41 || geom.lat > 51.5 || geom.lon < -5.5 || geom.lon > 10) return null // hors France métropolitaine
  const temp = splitList(r.carburants_rupture_temporaire)
  const def = splitList(r.carburants_rupture_definitive)
  const prices = {} as Record<FuelKey, FuelPrice>
  for (const f of FUELS) {
    const raw = r[`${f.key}_prix`]
    const value = typeof raw === 'number' && raw > 0 ? raw : null
    const maj = (r[`${f.key}_maj`] as string | null) ?? null
    let status: FuelPrice['status'] = 'unknown'
    if (temp.includes(f.apiName.toLowerCase())) status = 'temporary_out'
    else if (def.includes(f.apiName.toLowerCase())) status = 'definitive_out'
    else if (value !== null) status = 'available'
    prices[f.key] = { value, updatedAt: maj, status }
  }
  return {
    id: String(r.id),
    lat: geom.lat,
    lon: geom.lon,
    address: String(r.adresse ?? '').trim(),
    postcode: String(r.cp ?? ''),
    city: String(r.ville ?? '').trim(),
    region: String(r.region ?? 'Non renseignée'),
    regionCode: String(r.code_region ?? ''),
    department: String(r.departement ?? ''),
    automate24: r.horaires_automate_24_24 === 'Oui',
    hoursRaw: typeof r.horaires === 'string' ? r.horaires : null,
    prices,
  }
}

export const REFRESH_MS = 10 * 60 * 1000 // le flux officiel est actualisé toutes les 10 minutes

let cache: StationsSnapshot | null = null
let inflight: Promise<StationsSnapshot> | null = null

export function getCachedSnapshot() { return cache }

/** Récupération des stations. Cache mémoire valable 10 min ; force=true pour l'actualisation manuelle. */
export function loadStations(force = false, signal?: AbortSignal): Promise<StationsSnapshot> {
  if (!force && cache && Date.now() - cache.fetchedAt.getTime() < REFRESH_MS) return Promise.resolve(cache)
  if (inflight) return inflight
  inflight = odsExport<Raw>(DS_INSTANT, { select: SELECT, timezone: 'UTC' }, signal)
    .then((rows) => {
      const stations: Station[] = []
      let without = 0
      for (const r of rows) {
        const s = normalizeStation(r)
        if (s) stations.push(s)
        else without++
      }
      if (stations.length < 100) throw new Error('Jeu de données officiel anormalement vide.')
      cache = { stations, fetchedAt: new Date(), withoutLocation: without, totalRecords: rows.length }
      recordNationalSnapshot(cache)
      return cache
    })
    .finally(() => { inflight = null })
  return inflight
}

/* ---- Relevés locaux : une moyenne nationale par heure max, conservée sur cet appareil ---- */
const LS_KEY = 'carbulis.snapshots.v1'
export interface LocalPoint { t: string; avg: Partial<Record<FuelKey, number>> }

export function readLocalSnapshots(): LocalPoint[] {
  try { return JSON.parse(localStorage.getItem(LS_KEY) ?? '[]') } catch { return [] }
}

function recordNationalSnapshot(s: StationsSnapshot) {
  try {
    const list = readLocalSnapshots()
    const last = list[list.length - 1]
    if (last && s.fetchedAt.getTime() - new Date(last.t).getTime() < 55 * 60 * 1000) return
    const avg: LocalPoint['avg'] = {}
    for (const f of FUELS) {
      const v = s.stations.map((x) => x.prices[f.key]).filter((p) => p.status === 'available').map((p) => p.value!)
      if (v.length > 50) avg[f.key] = v.reduce((a, b) => a + b, 0) / v.length
    }
    list.push({ t: s.fetchedAt.toISOString(), avg })
    localStorage.setItem(LS_KEY, JSON.stringify(list.slice(-24 * 60)))
  } catch { /* stockage indisponible : sans conséquence */ }
}
