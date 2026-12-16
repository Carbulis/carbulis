/**
 * Stockage local (navigateur) des propositions d'agents et de l'historique des décisions.
 * Production : persister côté serveur avec journal d'audit immuable.
 * Règle métier : une proposition ne quitte JAMAIS Carbulis sans décision humaine ; même après validation,
 * cette démo n'envoie rien (aucun connecteur externe).
 */
export type ProposalStatus = 'pending' | 'validated' | 'refused' | 'modified'
export type Priority = 'high' | 'medium' | 'low'
export interface Proposal {
  id: string; type: string; clientId: string; createdAt: string
  description: string; justification: string; dataUsed: string[]
  savingMonthly: number | null; priority: Priority; status: ProposalStatus
  origin: 'demo' | 'agent'
}
export interface Decision {
  id: string; proposalId: string; at: string; by: string
  action: 'created' | ProposalStatus; note?: string; changes?: string
}
export const STATUS_LABEL: Record<ProposalStatus, string> = { pending: 'En attente', validated: 'Validée', refused: 'Refusée', modified: 'Modifiée' }
export const PRIORITY_LABEL: Record<Priority, string> = { high: 'Haute', medium: 'Moyenne', low: 'Basse' }

const KP = 'carbulis.proposals.v1', KD = 'carbulis.decisions.v1'
const iso = (daysAgo: number) => new Date(Date.now() - daysAgo * 86400000).toISOString()

const SEED: Proposal[] = [
  { id: 'p-1001', type: 'Changement de station', clientId: 'c1', createdAt: iso(0.2), priority: 'high', status: 'pending', origin: 'demo', savingMonthly: 1350,
    description: "Orienter les tournées du dépôt de Lille vers les stations les moins chères du secteur pour le gazole.",
    justification: "Écart observé entre le prix moyen payé (1,97 €/L, fictif) et les stations les moins chères à 15 km du dépôt dans le flux officiel.",
    dataUsed: ['Prix instantanés officiels (gazole)', 'Consommation mensuelle client (démo)'] },
  { id: 'p-1002', type: 'Alerte anomalie', clientId: 'c2', createdAt: iso(0.5), priority: 'medium', status: 'pending', origin: 'demo', savingMonthly: null,
    description: "Hausse de volume de +50 % le mois dernier sur la flotte de livraison.",
    justification: "Volume du dernier mois très supérieur à la moyenne des 5 mois précédents : vérifier fraude, fuite ou changement d'activité avant toute recommandation.",
    dataUsed: ['Consommation mensuelle client (démo)'] },
  { id: 'p-1003', type: 'Alerte anomalie', clientId: 'c4', createdAt: iso(1), priority: 'high', status: 'pending', origin: 'demo', savingMonthly: null,
    description: "Baisse de volume de -18 % : cartes carburant potentiellement inutilisées.",
    justification: "Volume du dernier mois inférieur de 18 % à la moyenne des 5 mois précédents sans variation de flotte déclarée.",
    dataUsed: ['Consommation mensuelle client (démo)'] },
  { id: 'p-1004', type: 'Rapport hebdomadaire', clientId: 'c5', createdAt: iso(1.5), priority: 'low', status: 'pending', origin: 'demo', savingMonthly: 420,
    description: "Envoi du rapport hebdomadaire avec recommandation de remplissage en début de semaine.",
    justification: "Tendance baissière sur les relevés des 7 derniers jours ; économie potentielle non garantie.",
    dataUsed: ['Flux quotidien officiel (relevés par date)', 'Prévision Carbulis 7 jours'] },
  { id: 'p-1005', type: 'Alerte rupture', clientId: 'c3', createdAt: iso(2), priority: 'medium', status: 'pending', origin: 'demo', savingMonthly: null,
    description: "Prévenir la collectivité des ruptures de SP95-E10 signalées autour de ses points de ravitaillement.",
    justification: "Ruptures temporaires déclarées dans le flux officiel pour plusieurs stations de la région.",
    dataUsed: ['Ruptures déclarées (flux instantané officiel)'] },
]

export function loadProposals(): Proposal[] {
  try {
    const s = localStorage.getItem(KP)
    if (s) return JSON.parse(s)
  } catch { /* ignore */ }
  localStorage.setItem(KP, JSON.stringify(SEED))
  return SEED
}
export function loadDecisions(): Decision[] {
  try { return JSON.parse(localStorage.getItem(KD) ?? '[]') } catch { return [] }
}
function save(p: Proposal[], d: Decision[]) {
  localStorage.setItem(KP, JSON.stringify(p)); localStorage.setItem(KD, JSON.stringify(d))
  window.dispatchEvent(new Event('carbulis:proposals'))
}

export function decide(id: string, action: ProposalStatus, by: string, note?: string, patch?: Partial<Proposal>) {
  const ps = loadProposals(), ds = loadDecisions()
  const p = ps.find((x) => x.id === id)
  if (!p) return
  const changes = patch ? Object.keys(patch).map((k) => `${k}: « ${String((p as unknown as Record<string, unknown>)[k])} » → « ${String((patch as Record<string, unknown>)[k])} »`).join(' ; ') : undefined
  Object.assign(p, patch ?? {}, { status: action })
  ds.unshift({ id: `d-${Date.now()}`, proposalId: id, at: new Date().toISOString(), by, action, note, changes })
  save(ps, ds)
}

export function addProposal(p: Omit<Proposal, 'id' | 'createdAt' | 'status'>, by: string): Proposal {
  const ps = loadProposals(), ds = loadDecisions()
  const np: Proposal = { ...p, id: `p-${Date.now().toString().slice(-6)}`, createdAt: new Date().toISOString(), status: 'pending' }
  ps.unshift(np)
  ds.unshift({ id: `d-${Date.now()}`, proposalId: np.id, at: np.createdAt, by, action: 'created', note: 'Proposition créée depuis le chat de l’agent superviseur — en attente de validation humaine.' })
  save(ps, ds)
  return np
}
