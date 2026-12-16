import type { DemoClient } from '../../data/demo/clients'
import type { Station } from '../../types/fuel'
import { fuelLabel } from '../../types/fuel'
import { nationalStats, regionalStats, ruptureStats } from '../../utils/ranking'
import type { ForecastResult } from '../../services/forecasts/forecast'
import { fmtCents, fmtEur, fmtPrice } from '../../utils/format'

export type ReportStatus = 'draft' | 'review' | 'validated'
export const REPORT_STATUS_LABEL: Record<ReportStatus, string> = { draft: 'Brouillon', review: 'À valider', validated: 'Validé' }
export interface Report {
  id: string; clientId: string; week: string; createdAt: string; status: ReportStatus
  origin: 'demo' | 'computed'
  metrics: { avgPrice: number | null; regionGap: number | null; monthlySpend: number; potentialSaving: number; trend: string }
  summary: string; anomalies: string[]; recommendations: string[]; agentComment: string
  history: { at: string; by: string; action: string }[]
}
const KEY = 'carbulis.reports.v1'
const wk = (d = new Date()) => { const t = new Date(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate())); const day = t.getUTCDay() || 7; t.setUTCDate(t.getUTCDate() + 4 - day); const y = new Date(Date.UTC(t.getUTCFullYear(), 0, 1)); return `${t.getUTCFullYear()}-S${String(Math.ceil(((+t - +y) / 86400000 + 1) / 7)).padStart(2, '0')}` }
export const currentWeek = () => wk()

const SEED: Report[] = [{
  id: 'r-seed-1', clientId: 'c1', week: wk(new Date(Date.now() - 7 * 86400000)), createdAt: new Date(Date.now() - 6 * 86400000).toISOString(), status: 'validated', origin: 'demo',
  metrics: { avgPrice: 2.02, regionGap: 0.01, monthlySpend: 14800, potentialSaving: 900, trend: 'baisse' },
  summary: "Semaine précédente : prix du gazole en baisse régulière. Rapport d'exemple (données de démonstration).",
  anomalies: [], recommendations: ["Privilégier les stations les moins chères à moins de 15 km du dépôt."], agentComment: 'Exemple de commentaire validé par le chargé de clientèle.',
  history: [{ at: new Date(Date.now() - 6 * 86400000).toISOString(), by: 'Julien Roche', action: 'Validé' }],
}]
export function loadReports(): Report[] {
  try { const s = localStorage.getItem(KEY); if (s) return JSON.parse(s) } catch { /* ignore */ }
  localStorage.setItem(KEY, JSON.stringify(SEED)); return SEED
}
export function saveReports(r: Report[]) { localStorage.setItem(KEY, JSON.stringify(r)); window.dispatchEvent(new Event('carbulis:reports')) }

export function buildReport(c: DemoClient, stations: Station[], fc: ForecastResult | null, by: string): Report {
  const nat = nationalStats(stations, c.fuel)
  const reg = regionalStats(stations, c.fuel).find((r) => r.region === c.region)
  const regionPrices = stations.filter((s) => s.region === c.region && s.prices[c.fuel].status === 'available').map((s) => s.prices[c.fuel].value!).sort((a, b) => a - b)
  const low = regionPrices.slice(0, 20)
  const target = low.length ? low.reduce((a, b) => a + b, 0) / low.length : null
  const vol = c.vehicles * c.litersPerVehicle
  const potential = target ? Math.max(0, vol * (c.avgPaid - target)) : 0
  const rup = ruptureStats(stations, c.fuel).find((r) => r.region === c.region)
  const trend = fc?.ok ? (fc.trend === 'up' ? 'hausse' : fc.trend === 'down' ? 'baisse' : 'stable') : 'indéterminée'
  const anomalies: string[] = []
  if (reg && reg.gapToNational > 0.02) anomalies.push(`${c.region} : prix moyen supérieur de ${fmtCents(reg.gapToNational)} à la moyenne nationale.`)
  if (rup && rup.rate > 0.03) anomalies.push(`${c.region} : ${(rup.rate * 100).toFixed(1)} % des stations déclarent une rupture temporaire de ${fuelLabel(c.fuel)}.`)
  const recs: string[] = []
  if (target && c.avgPaid > target) recs.push(`Orienter les pleins vers les stations les moins chères de ${c.region} (moyenne des 20 moins chères : ${fmtPrice(target)}, contre ${fmtPrice(c.avgPaid)} payé — chiffres client de démonstration).`)
  if (fc?.ok && fc.confidence !== 'low') recs.push(fc.trend === 'up' ? 'Anticiper les pleins en début de semaine : hausse attendue.' : fc.trend === 'down' ? 'Limiter les pleins aux besoins immédiats : baisse attendue.' : 'Pas de timing particulier à recommander : prix attendus stables.')
  else recs.push('Pas de recommandation de timing : la prévision n’est pas assez fiable cette semaine.')
  return {
    id: `r-${Date.now()}`, clientId: c.id, week: wk(), createdAt: new Date().toISOString(), status: 'draft', origin: 'computed',
    metrics: { avgPrice: nat?.avg ?? null, regionGap: reg?.gapToNational ?? null, monthlySpend: vol * c.avgPaid, potentialSaving: potential, trend },
    summary: `${c.name} — semaine ${wk()}. Prix moyen national ${fuelLabel(c.fuel)} : ${nat ? fmtPrice(nat.avg) : 'indisponible'}. Dépense mensuelle estimée : ${fmtEur(vol * c.avgPaid)} (volumes et prix payés fictifs). Tendance sur 7 jours : ${trend}.`,
    anomalies, recommendations: recs,
    agentComment: `[Mode démonstration — aucune IA connectée] Brouillon généré par règles à partir des prix officiels. Économie théorique estimée à ${fmtEur(potential)}/mois, non garantie. À relire avant validation.`,
    history: [{ at: new Date().toISOString(), by, action: 'Brouillon généré' }],
  }
}
