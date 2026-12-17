/**
 * Agent superviseur en mode réel : la question part vers l'API Carbulis (POST /v1/agent/question),
 * qui la relaie au serveur Mastra interne. Le navigateur ne détient aucune clé du fournisseur d'IA.
 * Le garde-fou de thème s'applique côté serveur : une question hors sujet reçoit un refus fixe.
 */
import { apiPost } from '../datacarbu/client'
import type { AgentReply, AgentService } from './agentService'

/** Réponse du serveur Mastra (voir apps/mastra, askAgent). */
export interface LiveAnswer {
  text: string
  refused?: boolean
  toolCalls: { tool: string; status: 'ok' | 'error' | 'blocked' }[]
  budgetReached?: boolean
}

const TOOL_LABEL: Record<string, string> = {
  'get-live-prices': 'Prix instantanés officiels (data.economie.gouv.fr)',
  'find-nearby-stations': 'Stations proches (base Carbulis)',
  'geocode-address': 'Géocodage (Géoplateforme)',
  'read-forecasts': 'Prévision nationale Carbulis',
  'run-read-only-sql': 'Base de prix Carbulis (lecture seule)',
  'draft-alert': 'Brouillon d’alerte (validation humaine)',
}

export function replyFromAnswer(a: LiveAnswer): AgentReply {
  const paragraphs = a.text.split(/\n{2,}/).map((p) => p.trim()).filter(Boolean)
  if (a.refused) return { title: 'Hors du cadre de l’agent', paragraphs, indicators: [], sources: [] }
  const used = [...new Set(a.toolCalls.filter((c) => c.status === 'ok').map((c) => c.tool))]
  const failed = a.toolCalls.some((c) => c.status !== 'ok')
  const limits = [a.budgetReached ? 'Limite d’appels atteinte : réponse construite avec les informations déjà obtenues.' : '', failed ? 'Une source n’a pas répondu : la réponse peut être incomplète.' : ''].filter(Boolean).join(' ')
  return {
    title: 'Réponse de l’agent',
    paragraphs: paragraphs.length ? paragraphs : ['L’agent n’a pas produit de réponse.'],
    indicators: [],
    sources: used.map((t) => ({ kind: t === 'read-forecasts' ? 'forecast' as const : t === 'draft-alert' ? 'computed' as const : 'official' as const, label: TOOL_LABEL[t] ?? t })),
    limits: limits || 'Réponse générée par une IA à partir des données Carbulis : à vérifier avant toute décision.',
  }
}

export const liveAgent: AgentService = {
  mode: 'live',
  async ask(question) {
    return replyFromAnswer(await apiPost<LiveAnswer>('/v1/agent/question', { question }))
  },
}
