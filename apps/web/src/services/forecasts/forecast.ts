export interface SeriesPoint { date: string; value: number; n: number }
export interface ForecastPoint { date: string; value: number; low: number; high: number }
export type Confidence = 'high' | 'medium' | 'low'
export interface ForecastResult {
  ok: boolean
  reason?: string
  points: ForecastPoint[]
  trend: 'up' | 'down' | 'flat'
  slopePerDay: number
  confidence: Confidence
  usedPoints: number
  sigma: number
}

/** Seuils : un jour n'entre dans le calcul que s'il repose sur assez de relevés officiels */
export const MIN_N_PER_DAY = 100
export const MIN_POINTS = 8

const addDays = (iso: string, k: number) => {
  const d = new Date(iso + 'T12:00:00Z'); d.setUTCDate(d.getUTCDate() + k); return d.toISOString().slice(0, 10)
}

/**
 * Régression linéaire pondérée (poids décroissants pour les jours anciens) + tendance amortie (φ=0,9),
 * intervalle ≈ 80 % : ±1,28·σ·√h, σ = écart-type des résidus. Méthode simple, explicable, non officielle.
 */
export function forecast7(series: SeriesPoint[], horizon = 7): ForecastResult {
  const pts = series.filter((p) => p.n >= MIN_N_PER_DAY).slice(-14)
  const empty: ForecastResult = { ok: false, points: [], trend: 'flat', slopePerDay: 0, confidence: 'low', usedPoints: pts.length, sigma: 0 }
  if (pts.length < MIN_POINTS) {
    return { ...empty, reason: `Données insuffisantes : ${pts.length} jour(s) fiables sur ${MIN_POINTS} requis. Aucune prévision n'est affichée pour éviter une estimation trompeuse.` }
  }
  const t0 = new Date(pts[0].date + 'T12:00:00Z').getTime()
  const xs = pts.map((p) => (new Date(p.date + 'T12:00:00Z').getTime() - t0) / 86400000)
  const ys = pts.map((p) => p.value)
  const ws = pts.map((_, i) => Math.pow(0.9, pts.length - 1 - i))
  const sw = ws.reduce((a, b) => a + b, 0)
  const mx = ws.reduce((a, w, i) => a + w * xs[i], 0) / sw
  const my = ws.reduce((a, w, i) => a + w * ys[i], 0) / sw
  const sxx = ws.reduce((a, w, i) => a + w * (xs[i] - mx) ** 2, 0)
  const sxy = ws.reduce((a, w, i) => a + w * (xs[i] - mx) * (ys[i] - my), 0)
  const slope = sxx > 0 ? sxy / sxx : 0
  const icpt = my - slope * mx
  const resid = ys.map((y, i) => y - (icpt + slope * xs[i]))
  const sigma = Math.sqrt(resid.reduce((a, r) => a + r * r, 0) / Math.max(1, pts.length - 2))
  const lastX = xs[xs.length - 1]
  const level = icpt + slope * lastX // niveau lissé du dernier jour
  const phi = 0.9
  const out: ForecastPoint[] = []
  let cum = 0
  for (let h = 1; h <= horizon; h++) {
    cum += Math.pow(phi, h)
    const v = level + slope * cum
    const band = 1.28 * sigma * Math.sqrt(h)
    out.push({ date: addDays(pts[pts.length - 1].date, h), value: v, low: v - band, high: v + band })
  }
  const total = out[out.length - 1].value - level
  const trend = Math.abs(total) < 0.01 ? 'flat' : total > 0 ? 'up' : 'down'
  const rel = sigma / my
  // Plafonnée à « moyenne » : la série est reconstruite à partir d'un flux non archivé (biais de composition),
  // une confiance « élevée » serait trompeuse. Le type 'high' est réservé à une future série historique complète (backend).
  const confidence: Confidence = pts.length >= 9 && rel < 0.025 ? 'medium' : 'low'
  return { ok: true, points: out, trend, slopePerDay: total / horizon, confidence, usedPoints: pts.length, sigma }
}
