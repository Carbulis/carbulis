export type FuelKey = 'gazole' | 'sp95' | 'sp98' | 'e10' | 'e85' | 'gplc'

export interface FuelDef {
  key: FuelKey
  label: string
  /** Nom exact dans le jeu "quotidien" (champ prix_nom) */
  apiName: string
}

export const FUELS: FuelDef[] = [
  { key: 'gazole', label: 'Gazole', apiName: 'Gazole' },
  { key: 'e10', label: 'SP95-E10', apiName: 'E10' },
  { key: 'sp95', label: 'SP95', apiName: 'SP95' },
  { key: 'sp98', label: 'SP98', apiName: 'SP98' },
  { key: 'e85', label: 'E85', apiName: 'E85' },
  { key: 'gplc', label: 'GPLc', apiName: 'GPLc' },
]

export const fuelLabel = (k: FuelKey) => FUELS.find((f) => f.key === k)!.label

/**
 * available      : prix officiel renseigné, pas de rupture déclarée
 * temporary_out  : rupture temporaire déclarée
 * definitive_out : carburant définitivement non distribué
 * unknown        : aucun prix ni rupture déclarés (donnée non renseignée)
 */
export type FuelStatus = 'available' | 'temporary_out' | 'definitive_out' | 'unknown'

export interface FuelPrice {
  value: number | null
  /** Date de mise à jour du PRIX (source officielle, ISO) */
  updatedAt: string | null
  status: FuelStatus
}

export interface DayHours {
  day: number // 1 = lundi … 7 = dimanche
  name: string
  closed: boolean
  /** null = horaires non renseignés pour ce jour */
  slots: { open: string; close: string }[] | null
}

export interface Station {
  id: string
  lat: number
  lon: number
  address: string
  postcode: string
  city: string
  region: string
  regionCode: string
  department: string
  /** Automate de paiement 24h/24 (champ horaires_automate_24_24) — n'implique pas une station ouverte 24h/24 */
  automate24: boolean
  hoursRaw: string | null
  prices: Record<FuelKey, FuelPrice>
}

export interface StationsSnapshot {
  stations: Station[]
  /** Date de RÉCUPÉRATION par l'application (≠ date de mise à jour des prix) */
  fetchedAt: Date
  /** Nombre de stations de la source sans coordonnées exploitables */
  withoutLocation: number
  totalRecords: number
}
