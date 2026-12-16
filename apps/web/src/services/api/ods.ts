/**
 * Client OpenDataSoft Explore API v2.1 — data.economie.gouv.fr
 * Accès public, sans clé (CORS ouvert : Access-Control-Allow-Origin: *).
 * Quota constaté : 50 000 requêtes / jour / IP (en-têtes X-RateLimit-*).
 * Aucune clé secrète dans le frontend.
 */
export const ODS_BASE = 'https://data.economie.gouv.fr/api/explore/v2.1/catalog/datasets'
export const DS_INSTANT = 'prix-des-carburants-en-france-flux-instantane-v2'
export const DS_DAILY = 'prix-carburants-quotidien'

export class ApiError extends Error {
  constructor(message: string, public status?: number, public kind: 'network' | 'http' | 'quota' | 'format' = 'http') {
    super(message)
  }
}

export interface RateLimit { remaining: number | null; limit: number | null }
export let lastRateLimit: RateLimit = { remaining: null, limit: null }

async function request(url: string, signal?: AbortSignal): Promise<Response> {
  let res: Response
  try {
    res = await fetch(url, { signal, headers: { Accept: 'application/json' } })
  } catch (e) {
    if ((e as Error).name === 'AbortError') throw e
    throw new ApiError("Impossible de joindre data.economie.gouv.fr (réseau indisponible ou service injoignable).", undefined, 'network')
  }
  const rem = res.headers.get('X-RateLimit-Remaining')
  const lim = res.headers.get('X-RateLimit-Limit')
  lastRateLimit = { remaining: rem ? Number(rem) : null, limit: lim ? Number(lim) : null }
  if (res.status === 429) throw new ApiError('Quota de requêtes de la source officielle atteint. Réessayez plus tard.', 429, 'quota')
  if (!res.ok) throw new ApiError(`La source officielle a répondu avec une erreur (HTTP ${res.status}).`, res.status)
  return res
}

export async function odsRecords<T = Record<string, unknown>>(
  dataset: string,
  params: Record<string, string | number>,
  signal?: AbortSignal,
): Promise<T[]> {
  const qs = new URLSearchParams(Object.entries(params).map(([k, v]) => [k, String(v)]))
  const res = await request(`${ODS_BASE}/${dataset}/records?${qs}`, signal)
  const json = await res.json()
  if (!json || !Array.isArray(json.results)) throw new ApiError('Réponse inattendue de la source officielle.', res.status, 'format')
  return json.results as T[]
}

/** Export complet (toutes les lignes en une requête) */
export async function odsExport<T = Record<string, unknown>>(
  dataset: string,
  params: Record<string, string>,
  signal?: AbortSignal,
): Promise<T[]> {
  const qs = new URLSearchParams(params)
  const res = await request(`${ODS_BASE}/${dataset}/exports/json?${qs}`, signal)
  const json = await res.json()
  if (!Array.isArray(json)) throw new ApiError('Réponse inattendue de la source officielle.', res.status, 'format')
  return json as T[]
}
