import { DS_DAILY, odsRecords } from '../api/ods'
import type { FuelKey } from '../../types/fuel'
import { FUELS } from '../../types/fuel'
import type { SeriesPoint } from '../forecasts/forecast'
import { apiEnabled } from '../datacarbu/client'
import { fetchApiSeries } from '../datacarbu/series'

/**
 * ATTENTION — nature des données :
 * le jeu officiel "Flux quotidien" contient UNE ligne par station et par carburant (dernier prix connu),
 * pas une série chronologique. Un jour D n'y contient que les stations dont le DERNIER relevé date de D.
 * La série ci-dessous = "prix moyen des relevés datés du jour D" (avec le nombre de relevés n).
 * Elle est indicative (biais de composition sur les jours anciens) et n'est pas un indice national officiel.
 */
const memo = new Map<string, Promise<SeriesPoint[]>>()

const apiName = (k: FuelKey) => FUELS.find((f) => f.key === k)!.apiName

export function fetchUpdateSeries(fuel: FuelKey, days: number, regionName?: string): Promise<SeriesPoint[]> {
  const key = `${fuel}|${days}|${regionName ?? ''}|${new Date().toISOString().slice(0, 13)}`
  const hit = memo.get(key)
  if (hit) return hit
  // Série nationale : on préfère l'API DATACarbu (si configurée), avec repli sur la source officielle.
  if (apiEnabled && !regionName) {
    const viaApi = fetchApiSeries(fuel, days).then((rows) => {
      if (rows.length === 0) throw new Error('Série vide')
      return rows
    }).catch(() => fetchOfficialSeries(fuel, days, regionName))
    viaApi.catch(() => memo.delete(key))
    memo.set(key, viaApi)
    return viaApi
  }
  const p = fetchOfficialSeries(fuel, days, regionName)
  p.catch(() => memo.delete(key))
  memo.set(key, p)
  return p
}

function fetchOfficialSeries(fuel: FuelKey, days: number, regionName?: string): Promise<SeriesPoint[]> {
  const since = new Date(Date.now() - days * 86400000).toISOString().slice(0, 10)
  const expr = "date_format(prix_maj,'yyyy-MM-dd')"
  const where = `prix_nom="${apiName(fuel)}" and prix_maj>="${since}"` + (regionName ? ` and reg_name="${regionName.replace(/"/g, '')}"` : '')
  return odsRecords<Record<string, unknown>>(DS_DAILY, {
    // Particularité de l'API : la valeur d'une expression de date n'est renvoyée sous sa clé que si un alias est déclaré
    select: `${expr} as d, avg(prix_valeur) as m, count(*) as n`,
    group_by: expr,
    where,
    order_by: expr,
    limit: 100,
  }).then((rows) =>
    rows
      .map((r) => ({ date: String(r[expr] ?? r.d), value: Number(r.m), n: Number(r.n) }))
      .filter((r) => /^\d{4}-\d{2}-\d{2}$/.test(r.date) && Number.isFinite(r.value)),
  )
}

export const SERIES_CAVEAT =
  "Série reconstruite à partir du jeu officiel « Flux quotidien » : moyenne des prix dont le dernier relevé date de chaque jour (n = nombre de relevés). " +
  "Ce n'est pas un indice national officiel : les jours anciens ne contiennent que les stations qui n'ont pas modifié leur prix depuis."
