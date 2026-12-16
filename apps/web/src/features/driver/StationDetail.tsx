import { Clock, ExternalLink, Navigation, Moon, TriangleAlert } from 'lucide-react'
import { FUELS, type Station } from '../../types/fuel'
import { Badge, Modal, SourceTag } from '../../components/ui/ui'
import { ageLabel, fmtDateTime, fmtKm, fmtPrice, isStale } from '../../utils/format'
import { googleNavUrl, haversineKm, navUrl } from '../../utils/geo'
import { isOpenAllDay, openState, parseHours, todayLabel } from '../../utils/hours'
import { useStations } from '../../hooks/useStations'

const STATUS = {
  available: ['gain', 'Disponible'], temporary_out: ['danger', 'Rupture temporaire'],
  definitive_out: ['neutral', 'Non distribué (rupture définitive)'], unknown: ['neutral', 'Non renseigné'],
} as const

export function OpenBadge({ s }: { s: Station }) {
  const st = openState(s)
  if (st === 'open') return <Badge tone="gain">Ouverte</Badge>
  if (st === 'closed') return s.automate24 ? <Badge tone="warn">Fermée · automate 24h/24</Badge> : <Badge tone="danger">Fermée</Badge>
  return s.automate24 ? <Badge tone="info" icon={<Moon className="size-3" />}>Automate 24h/24</Badge> : <Badge>Horaires non renseignés</Badge>
}

export default function StationDetail({ station, origin, onClose }: { station: Station | null; origin: { lat: number; lon: number } | null; onClose: () => void }) {
  const { snapshot } = useStations()
  const s = station
  const hours = s ? parseHours(s.hoursRaw) : null
  return (
    <Modal open={!!s} onClose={onClose} title={s ? `${s.city} — ${s.address || 'adresse non renseignée'}` : 'Station'}>
      {s && (
        <div className="space-y-5">
          <div className="flex flex-wrap items-center gap-2">
            <OpenBadge s={s} />
            {isOpenAllDay(s) && <Badge tone="info">Ouverte 24h/24</Badge>}
            {origin && <Badge>{fmtKm(haversineKm(origin.lat, origin.lon, s.lat, s.lon))} de votre position</Badge>}
            <span className="text-sm text-muted">{s.postcode} {s.city} · {s.department}</span>
          </div>

          <div className="flex flex-col gap-2 sm:flex-row">
            <a className="inline-flex min-h-14 flex-1 items-center justify-center gap-2 rounded-lg bg-brand px-4 font-bold text-ink" href={googleNavUrl(s.lat, s.lon)} target="_blank" rel="noreferrer noopener"><Navigation className="size-5" aria-hidden />Itinéraire (Google Maps)<span className="sr-only"> — s'ouvre dans un nouvel onglet</span></a>
            <a className="inline-flex min-h-14 items-center justify-center gap-2 rounded-lg border border-line px-4 font-bold" href={navUrl(s.lat, s.lon)} target="_blank" rel="noreferrer noopener"><ExternalLink className="size-4" aria-hidden />OpenStreetMap<span className="sr-only"> — s'ouvre dans un nouvel onglet</span></a>
          </div>

          <div>
            <h3 className="mb-2 flex items-center gap-2 font-extrabold">Carburants <SourceTag kind="official" /></h3>
            <ul className="divide-y divide-line rounded-lg border border-line">
              {FUELS.map((f) => {
                const p = s.prices[f.key]; const [tone, label] = STATUS[p.status]
                return (
                  <li key={f.key} className="flex items-center justify-between gap-3 p-3">
                    <div><p className="font-bold">{f.label}</p><Badge tone={tone}>{label}</Badge></div>
                    <div className="text-right">
                      <p className={`num text-xl font-extrabold ${p.status === 'available' ? '' : 'text-muted'}`}>{p.status === 'available' ? fmtPrice(p.value) : '—'}</p>
                      {p.updatedAt && p.status === 'available' && <p className={`text-xs ${isStale(p.updatedAt) ? 'font-bold text-warn' : 'text-muted'}`}>{isStale(p.updatedAt) && <TriangleAlert className="mr-1 inline size-3" aria-hidden />}Prix mis à jour {ageLabel(p.updatedAt)} ({fmtDateTime(p.updatedAt)})</p>}
                    </div>
                  </li>)
              })}
            </ul>
            {snapshot && <p className="mt-1 text-xs text-muted">Données récupérées par Carbulis le {fmtDateTime(snapshot.fetchedAt)} — distinct de la date de mise à jour de chaque prix ci-dessus.</p>}
          </div>

          <div>
            <h3 className="mb-2 flex items-center gap-2 font-extrabold"><Clock className="size-4" aria-hidden />Horaires</h3>
            <p className="mb-2 text-sm">Aujourd'hui : <b>{todayLabel(s)}</b></p>
            {hours && hours.some((d) => d.slots || d.closed) ? (
              <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 text-sm">
                {hours.map((d) => <div key={d.day} className="contents"><dt className="font-bold">{d.name}</dt><dd className="num">{d.closed ? 'Fermée' : d.slots ? d.slots.map((x) => `${x.open}–${x.close}`).join(', ') : 'non renseigné'}</dd></div>)}
              </dl>
            ) : <p className="text-sm text-muted">Les horaires détaillés ne sont pas renseignés dans la source officielle.</p>}
            {s.automate24 && <p className="mt-2 text-sm text-muted">Automate de paiement 24h/24 déclaré : le carburant peut être servi hors horaires d'ouverture du point de vente.</p>}
          </div>
          <p className="text-xs text-muted">La source officielle ne fournit ni l'enseigne ni le nom de la station.</p>
        </div>
      )}
    </Modal>
  )
}
