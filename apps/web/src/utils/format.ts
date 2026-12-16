const nf = (d: number) => new Intl.NumberFormat('fr-FR', { minimumFractionDigits: d, maximumFractionDigits: d })
export const fmtPrice = (v: number | null | undefined) => (v == null ? '—' : `${nf(3).format(v)} €/L`)
export const fmtPriceShort = (v: number | null | undefined) => (v == null ? '—' : nf(3).format(v))
export const fmtEur = (v: number) => new Intl.NumberFormat('fr-FR', { style: 'currency', currency: 'EUR', maximumFractionDigits: 0 }).format(v)
export const fmtNum = (v: number, d = 0) => nf(d).format(v)
export const fmtKm = (v: number) => (v < 10 ? `${nf(1).format(v)} km` : `${nf(0).format(v)} km`)
export const fmtPct = (v: number, d = 1) => `${v > 0 ? '+' : ''}${nf(d).format(v)} %`
export const fmtCents = (eurPerL: number) => `${eurPerL > 0 ? '+' : ''}${nf(1).format(eurPerL * 100)} c€/L`

const TZ = 'Europe/Paris'
export const fmtDateTime = (d: Date | string | null | undefined) =>
  d ? new Intl.DateTimeFormat('fr-FR', { dateStyle: 'short', timeStyle: 'short', timeZone: TZ }).format(new Date(d)) : 'non renseignée'
export const fmtDate = (d: Date | string) =>
  new Intl.DateTimeFormat('fr-FR', { day: '2-digit', month: 'short', timeZone: TZ }).format(new Date(d))
export const fmtTime = (d: Date) => new Intl.DateTimeFormat('fr-FR', { timeStyle: 'short', timeZone: TZ }).format(d)

export function ageLabel(iso: string | null, now = new Date()): string {
  if (!iso) return 'date inconnue'
  const min = Math.max(0, Math.round((now.getTime() - new Date(iso).getTime()) / 60000))
  if (min < 60) return `il y a ${min} min`
  const h = Math.round(min / 60)
  if (h < 48) return `il y a ${h} h`
  return `il y a ${Math.round(h / 24)} j`
}
/** Prix considéré comme ancien au-delà de 72 h */
export const isStale = (iso: string | null, now = new Date()) =>
  !iso || now.getTime() - new Date(iso).getTime() > 72 * 3600 * 1000
