/**
 * Client de l'API DATACarbu (dépôt Carbulis/carbulis, apps/api).
 *
 * Désactivé tant que les deux réglages ne sont pas fournis à la compilation :
 *   VITE_DATACARBU_API_URL  ex. https://api.exemple.fr   (sans barre finale)
 *   VITE_DATACARBU_API_KEY  clé d'un client pilote
 * Sans eux, le site continue d'utiliser directement les données officielles.
 *
 * ATTENTION : un site statique n'a aucun endroit où cacher un secret. La clé finit dans le JavaScript
 * servi au navigateur et doit être considérée comme publique : côté API, limitez-la (CORS restreint
 * à ce site, lecture seule, quota) et révoquez-la en cas d'abus. Ne jamais y mettre de mot de passe de base.
 */
const BASE = String(import.meta.env.VITE_DATACARBU_API_URL ?? '').trim().replace(/\/+$/, '')
const KEY = String(import.meta.env.VITE_DATACARBU_API_KEY ?? '').trim()

export const apiEnabled = BASE !== '' && KEY !== ''

export class DatacarbuError extends Error {
  constructor(message: string, public status?: number) { super(message) }
}

export async function apiGet<T>(path: string, params: Record<string, string | number> = {}, signal?: AbortSignal): Promise<T> {
  if (!apiEnabled) throw new DatacarbuError("L'API DATACarbu n'est pas configurée.")
  const qs = new URLSearchParams(Object.entries(params).map(([k, v]) => [k, String(v)])).toString()
  let res: Response
  try {
    res = await fetch(`${BASE}${path}${qs ? `?${qs}` : ''}`, { signal, headers: { Accept: 'application/json', 'X-API-Key': KEY } })
  } catch (e) {
    if ((e as Error).name === 'AbortError') throw e
    throw new DatacarbuError("Impossible de joindre l'API DATACarbu.")
  }
  if (!res.ok) throw new DatacarbuError(`L'API DATACarbu a répondu avec une erreur (HTTP ${res.status}).`, res.status)
  return (await res.json()) as T
}

export async function apiPost<T>(path: string, body: unknown, signal?: AbortSignal): Promise<T> {
  if (!apiEnabled) throw new DatacarbuError("L'API DATACarbu n'est pas configurée.")
  let res: Response
  try {
    res = await fetch(`${BASE}${path}`, { method: 'POST', signal, headers: { Accept: 'application/json', 'Content-Type': 'application/json', 'X-API-Key': KEY }, body: JSON.stringify(body) })
  } catch (e) {
    if ((e as Error).name === 'AbortError') throw e
    throw new DatacarbuError("Impossible de joindre l'API DATACarbu.")
  }
  if (res.status === 503) throw new DatacarbuError("L'agent IA n'est pas disponible pour le moment.", 503)
  if (res.status === 429) throw new DatacarbuError('Trop de questions : patientez un instant puis réessayez.', 429)
  if (!res.ok) throw new DatacarbuError(`L'API DATACarbu a répondu avec une erreur (HTTP ${res.status}).`, res.status)
  return (await res.json()) as T
}
