import type { DayHours, Station } from '../types/fuel'

const cache = new Map<string, DayHours[] | null>()

type RawDay = { '@id'?: string; '@nom'?: string; '@ferme'?: string; horaire?: RawSlot | RawSlot[] }
type RawSlot = { '@ouverture'?: string; '@fermeture'?: string }

const norm = (t?: string) => (t ?? '').replace('.', ':')

export function parseHours(raw: string | null): DayHours[] | null {
  if (!raw) return null
  if (cache.has(raw)) return cache.get(raw)!
  let out: DayHours[] | null = null
  try {
    const j = JSON.parse(raw) as { jour?: RawDay[] | RawDay }
    const days = Array.isArray(j.jour) ? j.jour : j.jour ? [j.jour] : []
    out = days.map((d) => {
      const slotsRaw = d.horaire ? (Array.isArray(d.horaire) ? d.horaire : [d.horaire]) : []
      const slots = slotsRaw
        .filter((s) => s['@ouverture'] && s['@fermeture'])
        .map((s) => ({ open: norm(s['@ouverture']), close: norm(s['@fermeture']) }))
      return {
        day: Number(d['@id']),
        name: d['@nom'] ?? '',
        closed: d['@ferme'] === '1',
        slots: slots.length ? slots : null,
      }
    })
    if (!out.length) out = null
  } catch { out = null }
  cache.set(raw, out)
  return out
}

const toMin = (t: string) => { const [h, m] = t.split(':').map(Number); return h * 60 + (m || 0) }

export function parisNow(now = new Date()): { day: number; minutes: number } {
  const parts = new Intl.DateTimeFormat('en-GB', { timeZone: 'Europe/Paris', weekday: 'short', hour: '2-digit', minute: '2-digit', hour12: false }).formatToParts(now)
  const wd = parts.find((p) => p.type === 'weekday')!.value
  const h = Number(parts.find((p) => p.type === 'hour')!.value) % 24
  const m = Number(parts.find((p) => p.type === 'minute')!.value)
  const day = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].indexOf(wd) + 1
  return { day, minutes: h * 60 + m }
}

/**
 * open    : ouverte d'après les horaires déclarés
 * closed  : fermée d'après les horaires déclarés
 * unknown : horaires non renseignés
 */
export type OpenState = 'open' | 'closed' | 'unknown'

export function openState(s: Station, now = new Date()): OpenState {
  const hours = parseHours(s.hoursRaw)
  if (!hours) return 'unknown'
  const { day, minutes } = parisNow(now)
  const d = hours.find((h) => h.day === day)
  if (!d) return 'unknown'
  if (d.closed) return 'closed'
  if (!d.slots) return 'unknown'
  const ok = d.slots.some((sl) => {
    const a = toMin(sl.open), b = toMin(sl.close)
    return b >= a ? minutes >= a && minutes <= b : minutes >= a || minutes <= b
  })
  return ok ? 'open' : 'closed'
}

/** Ouverte 24h/24 tous les jours d'après les horaires déclarés (≠ simple automate de paiement) */
export function isOpenAllDay(s: Station): boolean {
  const hours = parseHours(s.hoursRaw)
  if (!hours || hours.length < 7) return false
  return hours.every((d) => !d.closed && d.slots?.some((sl) => toMin(sl.open) === 0 && toMin(sl.close) >= 1439))
}

/** Accessible maintenant : ouverte, ou automate de paiement 24h/24 */
export function accessibleNow(s: Station, now = new Date()): boolean {
  return openState(s, now) === 'open' || s.automate24
}

export function todayLabel(s: Station, now = new Date()): string {
  const hours = parseHours(s.hoursRaw)
  const { day } = parisNow(now)
  const d = hours?.find((h) => h.day === day)
  if (!d) return 'Horaires non renseignés'
  if (d.closed) return "Fermée aujourd'hui"
  if (!d.slots) return 'Horaires non renseignés'
  return d.slots.map((x) => `${x.open}–${x.close}`).join(', ')
}
