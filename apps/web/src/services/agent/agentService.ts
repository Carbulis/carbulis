/**
 * Agent superviseur — MODE DÉMONSTRATION.
 * Aucune IA n'est connectée : les réponses sont produites par des règles déterministes à partir des
 * données officielles chargées dans l'application (ou de données clients fictives, signalées comme telles).
 *
 * Brancher un vrai modèle : implémenter `AgentService` avec un appel à un backend Carbulis
 * (POST /api/agent { messages, context }) qui détient la clé du fournisseur d'IA. Aucune clé dans le frontend.
 * Le contrat de réponse (AgentReply) et la règle « proposition = validation humaine » restent identiques.
 */
import type { Station } from '../../types/fuel'
import { fuelLabel } from '../../types/fuel'
import { nationalStats, regionalStats, ruptureStats } from '../../utils/ranking'
import { fetchUpdateSeries } from '../fuel/history'
import { forecast7 } from '../forecasts/forecast'
import { DEMO_CLIENTS, detectAnomalies } from '../../data/demo/clients'
import { computeSavings } from '../../utils/savings'
import { fmtCents, fmtEur, fmtPrice } from '../../utils/format'
import type { Proposal } from '../../features/validation/store'

export interface AgentReply {
  title: string
  paragraphs: string[]
  indicators: { label: string; value: string; tone?: 'gain' | 'warn' | 'danger' }[]
  recommendation?: string
  proposal?: Omit<Proposal, 'id' | 'createdAt' | 'status'>
  sources: { kind: 'official' | 'computed' | 'forecast' | 'demo'; label: string }[]
  limits?: string
}
export interface AgentContext { stations: Station[]; fetchedAt: Date }
export interface AgentService { mode: 'demo' | 'live'; ask(q: string, ctx: AgentContext): Promise<AgentReply> }

export const SUGGESTIONS = [
  'Quelles régions connaissent les plus fortes hausses ?',
  'Où peut-on réaliser le plus d’économies ?',
  'Quelles stations sont les moins chères ?',
  'Quelles entreprises présentent des anomalies ?',
  'Quand est-il préférable de faire le plein ?',
  'Quelle recommandation proposer à un client ?',
]
const has = (q: string, ...w: string[]) => w.some((x) => q.includes(x))
const norm = (s: string) => s.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '')
const OFFICIAL = { kind: 'official' as const, label: 'Prix des carburants — flux instantané (data.economie.gouv.fr)' }

export const demoAgent: AgentService = {
  mode: 'demo',
  async ask(raw, { stations, fetchedAt }) {
    const q = norm(raw)
    const fuel = has(q, 'e10', 'sp95') ? 'e10' : has(q, 'sp98') ? 'sp98' : 'gazole'
    const nat = nationalStats(stations, fuel)
    const regs = regionalStats(stations, fuel)
    if (!nat) return { title: 'Données indisponibles', paragraphs: ['Je ne peux pas répondre sans prix officiels chargés.'], indicators: [], sources: [] }

    if (has(q, 'hausse', 'augment')) {
      return {
        title: `Régions les plus chères — ${fuelLabel(fuel)}`,
        paragraphs: [`Je ne dispose pas d'archive régionale fiable pour mesurer une « hausse » dans le temps ; je compare donc le prix actuel de chaque région à la moyenne nationale (${fmtPrice(nat.avg)}).`],
        indicators: regs.slice(0, 3).map((r) => ({ label: r.region, value: `${fmtPrice(r.avg)} (${fmtCents(r.gapToNational)})`, tone: r.gapToNational > 0.02 ? 'warn' : undefined })),
        recommendation: `Surveiller en priorité ${regs[0].region} ; vérifier si les clients concernés peuvent s'approvisionner dans une région voisine moins chère.`,
        sources: [OFFICIAL, { kind: 'computed', label: 'Moyennes régionales (≥ 20 stations)' }],
        limits: "Écart au prix national actuel, pas une évolution temporelle.",
      }
    }
    if (has(q, 'econom')) {
      const fleet = { vehicles: 50, litersPerVehicle: 150 }
      const rows = regs.map((r) => {
        const prices = stations.filter((s) => s.region === r.region && s.prices[fuel].status === 'available').map((s) => s.prices[fuel].value!).sort((a, b) => a - b)
        const low = prices.slice(0, 20).reduce((a, b) => a + b, 0) / Math.min(20, prices.length)
        return { region: r.region, avg: r.avg, low, saving: computeSavings({ ...fleet, refPrice: r.avg, targetPrice: low }).monthlySaving }
      }).sort((a, b) => b.saving - a.saving).slice(0, 3)
      return {
        title: `Potentiel d'économies — flotte type 50 véhicules × 150 L (${fuelLabel(fuel)})`,
        paragraphs: ["Écart entre le prix moyen régional et la moyenne des 20 stations les moins chères de la région, appliqué à la flotte de référence."],
        indicators: rows.map((r) => ({ label: r.region, value: `${fmtEur(r.saving)}/mois`, tone: 'gain' as const })),
        recommendation: `Proposer en priorité un plan d'approvisionnement aux clients de ${rows[0].region}. Économies théoriques : rien n'est garanti.`,
        sources: [OFFICIAL, { kind: 'computed', label: 'Simulation Carbulis (volume × écart de prix)' }],
        limits: 'Suppose que tout le volume puisse être acheté dans les stations les moins chères.',
      }
    }
    if (has(q, 'station', 'moins chere')) {
      const top = stations.filter((s) => s.prices[fuel].status === 'available').sort((a, b) => a.prices[fuel].value! - b.prices[fuel].value!).slice(0, 5)
      return {
        title: `Stations ${fuelLabel(fuel)} les moins chères de France`,
        paragraphs: ["Classement parmi les stations avec prix renseigné et sans rupture déclarée."],
        indicators: top.map((s) => ({ label: `${s.city} (${s.postcode})`, value: fmtPrice(s.prices[fuel].value), tone: 'gain' as const })),
        recommendation: 'Vérifier la date de mise à jour de chaque prix avant de recommander : un prix très bas peut être ancien.',
        sources: [OFFICIAL],
        limits: 'Aucune prise en compte de la distance ni des horaires dans ce classement national ; utiliser la carte pour un classement local.',
      }
    }
    if (has(q, 'entreprise', 'client', 'anomal') && !has(q, 'recommandation')) {
      const an = detectAnomalies()
      return {
        title: 'Anomalies de consommation détectées',
        paragraphs: ['Comparaison du volume du dernier mois à la moyenne des cinq mois précédents (seuil ±15 %).', 'Données clients FICTIVES de démonstration.'],
        indicators: an.map((a) => ({ label: DEMO_CLIENTS.find((c) => c.id === a.clientId)!.name, value: `${a.deviationPct > 0 ? '+' : ''}${a.deviationPct.toFixed(0)} %`, tone: (a.kind === 'hausse' ? 'warn' : 'danger') as 'warn' | 'danger' })),
        recommendation: 'Contacter ces clients pour comprendre l’écart avant toute recommandation tarifaire.',
        sources: [{ kind: 'demo', label: 'Consommations clients (fictives)' }],
        limits: 'Données de démonstration : à remplacer par les transactions réelles via le backend.',
      }
    }
    if (has(q, 'quand', 'plein', 'moment')) {
      const series = await fetchUpdateSeries(fuel, 30).catch(() => null)
      const fc = series ? forecast7(series) : null
      if (!fc?.ok) return { title: 'Timing non évaluable', paragraphs: [fc?.reason ?? "Historique officiel indisponible."], indicators: [], sources: [{ kind: 'official', label: 'Flux quotidien' }], limits: 'Aucune estimation n’est fournie pour éviter une conclusion trompeuse.' }
      const d = fc.points[6].value - series!.filter((p) => p.n >= 100).at(-1)!.value
      return {
        title: `Quand faire le plein — ${fuelLabel(fuel)}`,
        paragraphs: [`Tendance prévue sur 7 jours : ${fc.trend === 'up' ? 'hausse' : fc.trend === 'down' ? 'baisse' : 'stable'} (${fmtCents(d)}), confiance ${fc.confidence === 'high' ? 'élevée' : fc.confidence === 'medium' ? 'moyenne' : 'faible'}.`],
        indicators: [{ label: 'Prix dans 7 jours (prévu)', value: fmtPrice(fc.points[6].value), tone: 'warn' }, { label: 'Jours fiables utilisés', value: String(fc.usedPoints) }],
        recommendation: fc.confidence === 'low' ? 'Confiance faible : ne pas changer le calendrier de remplissage sur cette base.' : fc.trend === 'up' ? 'Faire le plein en début de période.' : fc.trend === 'down' ? 'Retarder les pleins non urgents.' : 'Pas de timing particulier ; choisir la station la moins chère.',
        sources: [{ kind: 'official', label: 'Flux quotidien (relevés par date)' }, { kind: 'forecast', label: 'Prévision Carbulis 7 jours (non officielle)' }],
        limits: 'Estimation statistique ; ne tient pas compte du cours du pétrole.',
      }
    }
    if (has(q, 'recommandation', 'proposer')) {
      const an = detectAnomalies()
      const c = DEMO_CLIENTS.find((x) => x.id === 'c1')!
      const reg = regs.find((r) => r.region === c.region)
      const prices = stations.filter((s) => s.region === c.region && s.prices[c.fuel].status === 'available').map((s) => s.prices[c.fuel].value!).sort((a, b) => a - b)
      const low = prices.slice(0, 20).reduce((a, b) => a + b, 0) / Math.max(1, Math.min(20, prices.length))
      const saving = Math.max(0, computeSavings({ vehicles: c.vehicles, litersPerVehicle: c.litersPerVehicle, refPrice: c.avgPaid, targetPrice: low }).monthlySaving)
      const rup = ruptureStats(stations, c.fuel).find((r) => r.region === c.region)
      return {
        title: `Recommandation proposée — ${c.name}`,
        paragraphs: [`Le prix payé par ce client (${fmtPrice(c.avgPaid)}, donnée fictive) dépasse de ${fmtCents(c.avgPaid - low)} la moyenne des 20 stations les moins chères de ${c.region}.`, `${an.length} anomalie(s) de consommation détectée(s) chez l'ensemble des clients de démonstration.`],
        indicators: [{ label: 'Économie théorique', value: `${fmtEur(saving)}/mois`, tone: 'gain' }, { label: 'Écart régional au national', value: reg ? fmtCents(reg.gapToNational) : 'n/d' }, { label: 'Ruptures dans la région', value: rup ? `${(rup.rate * 100).toFixed(1)} %` : 'n/d' }],
        recommendation: 'Proposer un plan d’approvisionnement vers les stations les moins chères du secteur. Nécessite votre validation avant toute transmission.',
        proposal: { type: 'Changement de station', clientId: c.id, priority: 'medium', origin: 'agent', savingMonthly: Math.round(saving),
          description: `Orienter les tournées de ${c.name} vers les stations les moins chères de ${c.region} (${fuelLabel(c.fuel)}).`,
          justification: `Prix payé ${fmtPrice(c.avgPaid)} (fictif) vs moyenne des 20 stations les moins chères ${fmtPrice(low)} (officiel, ${fetchedAt.toLocaleString('fr-FR')}). Économie théorique, non garantie.`,
          dataUsed: ['Prix instantanés officiels', 'Flotte et prix payés du client (démo)'] },
        sources: [OFFICIAL, { kind: 'demo', label: 'Flotte et prix payés (fictifs)' }, { kind: 'computed', label: 'Simulation Carbulis' }],
        limits: 'Proposition en attente : aucune action n’est envoyée au client sans validation humaine.',
      }
    }
    return {
      title: 'Question non reconnue',
      paragraphs: ["Je suis en mode démonstration : je réponds à un nombre limité de questions à partir des données chargées. Essayez une des suggestions ci-dessous."],
      indicators: [], sources: [],
    }
  },
}
