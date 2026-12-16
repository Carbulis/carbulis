/**
 * DONNÉES DE DÉMONSTRATION — entreprises, flottes et consommations FICTIVES.
 * À remplacer par l'API client Carbulis (backend). Ne jamais présenter comme des données réelles.
 */
import type { FuelKey } from '../../types/fuel'

export interface DemoClient {
  id: string; name: string; sector: string; region: string
  vehicles: number; fuel: FuelKey; litersPerVehicle: number
  /** litres/mois sur les 6 derniers mois (fictif) */
  monthlyLiters: number[]
  /** prix moyen payé €/L sur le dernier mois (fictif) */
  avgPaid: number
}

export const DEMO_CLIENTS: DemoClient[] = [
  { id: 'c1', name: 'Lemaire Transports', sector: 'Transport routier', region: 'Hauts-de-France', vehicles: 50, fuel: 'gazole', litersPerVehicle: 150, monthlyLiters: [7350, 7480, 7520, 7390, 7610, 7500], avgPaid: 1.97 },
  { id: 'c2', name: 'Boulangeries Ferrand', sector: 'Artisans — livraison', region: 'Auvergne-Rhône-Alpes', vehicles: 12, fuel: 'gazole', litersPerVehicle: 110, monthlyLiters: [1300, 1280, 1330, 1310, 1290, 1980], avgPaid: 2.01 },
  { id: 'c3', name: 'Mairie de Valbonne-sur-Cèze', sector: 'Collectivité', region: 'Occitanie', vehicles: 28, fuel: 'e10', litersPerVehicle: 70, monthlyLiters: [1950, 1990, 1930, 1970, 1960, 1940], avgPaid: 1.88 },
  { id: 'c4', name: 'Express Colis Ouest', sector: 'Réseau de livraison', region: 'Bretagne', vehicles: 140, fuel: 'gazole', litersPerVehicle: 160, monthlyLiters: [22100, 22400, 22000, 22600, 22300, 18200], avgPaid: 1.99 },
  { id: 'c5', name: 'PME Électro-Services', sector: 'PME — interventions', region: 'Île-de-France', vehicles: 22, fuel: 'gazole', litersPerVehicle: 95, monthlyLiters: [2080, 2100, 2060, 2120, 2090, 2110], avgPaid: 2.04 },
]

export interface Anomaly { clientId: string; kind: 'hausse' | 'baisse'; deviationPct: number; text: string }
/** Écart du dernier mois vs moyenne des 5 mois précédents ; seuil ±15 % */
export function detectAnomalies(clients = DEMO_CLIENTS): Anomaly[] {
  const out: Anomaly[] = []
  for (const c of clients) {
    const prev = c.monthlyLiters.slice(0, -1)
    const mean = prev.reduce((a, b) => a + b, 0) / prev.length
    const last = c.monthlyLiters[c.monthlyLiters.length - 1]
    const dev = ((last - mean) / mean) * 100
    if (Math.abs(dev) >= 15) out.push({ clientId: c.id, kind: dev > 0 ? 'hausse' : 'baisse', deviationPct: dev, text: `Volume du dernier mois ${dev > 0 ? '+' : ''}${dev.toFixed(0)} % vs moyenne des 5 mois précédents` })
  }
  return out
}
