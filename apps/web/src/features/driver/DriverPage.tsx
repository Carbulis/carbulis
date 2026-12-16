import { useEffect, useMemo, useState, type FormEvent } from 'react'
import { LocateFixed, Search, TriangleAlert, Moon, Ban, Loader2 } from 'lucide-react'
import { FUELS, fuelLabel, type FuelKey, type Station } from '../../types/fuel'
import { useStations } from '../../hooks/useStations'
import { useLocalState } from '../../hooks/useLocalState'
import { rankStations, type AccessFilter, type SortMode } from '../../utils/ranking'
import { geocode, type Place } from '../../services/fuel/geocode'
import StationMap from '../../components/map/StationMap'
import StationDetail, { OpenBadge } from './StationDetail'
import { Badge, Button, Input, Notice, Select } from '../../components/ui/ui'
import { ageLabel, fmtKm, fmtPriceShort, isStale } from '../../utils/format'
import { haversineKm } from '../../utils/geo'

interface Origin { lat: number; lon: number; label: string }

export default function DriverPage() {
  const { snapshot, loading, error } = useStations()
  const [fuel, setFuel] = useLocalState<FuelKey>('carbulis.fuel', 'gazole')
  const [radius, setRadius] = useLocalState('carbulis.radius', 10)
  const [access, setAccess] = useLocalState<AccessFilter>('carbulis.access', 'all')
  const [sort, setSort] = useLocalState<SortMode>('carbulis.sort', 'price')
  const [origin, setOrigin] = useLocalState<Origin | null>('carbulis.origin', null)
  const [q, setQ] = useState('')
  const [places, setPlaces] = useState<Place[]>([])
  const [searching, setSearching] = useState(false)
  const [geoBusy, setGeoBusy] = useState(false)
  const [msg, setMsg] = useState<string | null>(null)
  const [selected, setSelected] = useState<string | null>(null)
  const [showOut, setShowOut] = useState(false)

  const stations = snapshot?.stations
  const ranked = useMemo(() => (stations && origin ? rankStations(stations, { fuel, origin, radiusKm: radius, access, sort }) : []), [stations, origin, fuel, radius, access, sort])
  const cheapest = useMemo(() => (stations && origin ? rankStations(stations, { fuel, origin, radiusKm: radius, access, sort: 'price' })[0] : undefined), [stations, origin, fuel, radius, access])
  const best = ranked[0]

  const outOfStock = useMemo(() => {
    if (!stations || !origin) return [] as { s: Station; d: number }[]
    return stations.filter((s) => s.prices[fuel].status === 'temporary_out').map((s) => ({ s, d: haversineKm(origin.lat, origin.lon, s.lat, s.lon) })).filter((x) => x.d <= radius).sort((a, b) => a.d - b.d)
  }, [stations, origin, fuel, radius])

  useEffect(() => { if (selected && stations && !stations.some((s) => s.id === selected)) setSelected(null) }, [stations, selected])

  function locate() {
    setMsg(null)
    if (!('geolocation' in navigator)) { setMsg("La géolocalisation n'est pas disponible sur cet appareil. Saisissez une adresse ou une ville."); return }
    setGeoBusy(true)
    navigator.geolocation.getCurrentPosition(
      (p) => { setOrigin({ lat: p.coords.latitude, lon: p.coords.longitude, label: 'Ma position' }); setGeoBusy(false); setPlaces([]) },
      (e) => {
        setGeoBusy(false)
        setMsg(e.code === 1 ? "Localisation refusée. Autorisez-la dans votre navigateur, ou saisissez une adresse ou une ville." : "Position introuvable pour le moment. Saisissez une adresse ou une ville.")
      },
      { enableHighAccuracy: false, timeout: 10000, maximumAge: 60000 },
    )
  }
  async function search(e: FormEvent) {
    e.preventDefault()
    if (q.trim().length < 2) return
    setSearching(true); setMsg(null)
    try {
      const r = await geocode(q.trim())
      if (!r.length) setMsg(`Aucune adresse trouvée pour « ${q} ».`)
      else if (r.length === 1) { setOrigin(r[0]); setPlaces([]) } else setPlaces(r)
    } catch (x) { setMsg((x as Error).message) } finally { setSearching(false) }
  }
  const selStation = stations?.find((s) => s.id === selected) ?? null

  return (
    <div className="mx-auto max-w-7xl">
      <h1 className="sr-only">Stations autour de vous</h1>
      {error && <div className="mb-3"><Notice tone="danger" title={snapshot ? "L'actualisation a échoué — les prix affichés peuvent être anciens" : 'Prix officiels indisponibles'}>{error} Aucune donnée de remplacement n'est affichée.</Notice></div>}

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-[26rem_1fr]">
        <div className="min-w-0 space-y-3 lg:max-h-[calc(100dvh-6rem)] lg:overflow-y-auto lg:pr-1">
          {/* 1. carburant */}
          <fieldset className="min-w-0">
            <legend className="mb-1 text-sm font-bold">Carburant</legend>
            <div className="-mx-1 flex gap-2 overflow-x-auto px-1 pb-1" role="radiogroup">
              {FUELS.map((f) => (
                <button key={f.key} role="radio" aria-checked={fuel === f.key} onClick={() => setFuel(f.key)}
                  className={`min-h-12 shrink-0 rounded-full border-2 px-5 text-base ${fuel === f.key ? 'border-brand bg-brand font-extrabold text-on-brand' : 'border-edge bg-transparent font-semibold'}`}>{f.label}</button>))}
            </div>
          </fieldset>

          {/* 2. position */}
          <div className="space-y-2">
            <Button size="lg" className="w-full" onClick={locate} disabled={geoBusy}>{geoBusy ? <Loader2 className="size-5 animate-spin" aria-hidden /> : <LocateFixed className="size-5" aria-hidden />}Autour de moi</Button>
            <form onSubmit={search} className="flex gap-2" role="search">
              <label htmlFor="addr" className="sr-only">Adresse ou ville</label>
              <Input id="addr" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Adresse ou ville" autoComplete="street-address" className="min-h-12 flex-1" />
              <Button type="submit" variant="secondary" className="min-h-12" disabled={searching} aria-label="Rechercher cette adresse"><Search className="size-5" aria-hidden /></Button>
            </form>
            {msg && <p role="alert" className="text-sm font-bold text-danger">{msg}</p>}
            {places.length > 0 && (
              <ul className="rounded-xl border border-line bg-card" aria-label="Résultats de la recherche d'adresse">
                {places.map((p) => <li key={p.label}><button className="min-h-12 w-full px-3 text-left text-sm hover:bg-surface" onClick={() => { setOrigin(p); setPlaces([]); setQ('') }}>{p.label}</button></li>)}
              </ul>)}
            {origin && <p className="text-xs text-muted">Position : <b className="text-ink">{origin.label}</b></p>}
          </div>

          {/* résultat principal */}
          {!origin && <Notice title="Choisissez où chercher">Touchez « Autour de moi » ou saisissez une ville : la station la moins chère s'affiche aussitôt.</Notice>}
          {origin && loading && !snapshot && <p role="status" className="text-sm text-muted">Chargement des prix officiels…</p>}
          {origin && snapshot && !best && <Notice tone="warn" title={`Aucune station ${fuelLabel(fuel)} disponible dans ${radius} km`}>Élargissez le rayon ou assouplissez le filtre d'accès.{outOfStock.length > 0 && ` ${outOfStock.length} station(s) en rupture temporaire dans ce rayon.`}</Notice>}
          {best && (
            <button onClick={() => setSelected(best.station.id)} className="block w-full rounded-xl border-2 border-brand bg-gain-bg p-4 text-left" aria-label={`Meilleure station : ${best.station.city}, ${fuelLabel(fuel)} ${fmtPriceShort(best.price)} euros le litre, à ${fmtKm(best.distanceKm)}. Voir le détail.`}>
              <p className="text-xs font-extrabold uppercase tracking-wide text-gain">{sort === 'price' ? 'La moins chère' : 'Meilleur compromis'} · {fuelLabel(fuel)}</p>
              <div className="mt-1 flex items-end justify-between gap-3">
                <p className="num text-5xl font-extrabold leading-none">{fmtPriceShort(best.price)}<span className="ml-1 text-lg">€/L</span></p>
                <p className="num text-right text-xl font-extrabold">{fmtKm(best.distanceKm)}</p>
              </div>
              <p className="mt-2 font-bold">{best.station.city}</p><p className="text-sm">{best.station.address}</p>
              <div className="mt-2 flex flex-wrap gap-1.5"><OpenBadge s={best.station} /><PriceAge iso={best.updatedAt} /></div>
              {sort === 'compromise' && cheapest && cheapest.station.id !== best.station.id && <p className="mt-2 text-xs">Prix le plus bas : {fmtPriceShort(cheapest.price)} €/L à {fmtKm(cheapest.distanceKm)}.</p>}
            </button>)}
          {/* 3. filtres */}
          <div className="grid grid-cols-2 gap-2">
            <div><label htmlFor="rad" className="mb-1 block text-sm font-bold">Rayon : <span className="num">{radius} km</span></label>
              <input id="rad" type="range" min={2} max={50} step={1} value={radius} onChange={(e) => setRadius(Number(e.target.value))} className="h-11 w-full accent-brand" /></div>
            <div><label htmlFor="acc" className="mb-1 block text-sm font-bold">Accès</label>
              <Select id="acc" value={access} onChange={(e) => setAccess(e.target.value as AccessFilter)}>
                <option value="all">Toutes les stations</option><option value="open">Accessibles maintenant</option><option value="automate">Automate 24h/24</option></Select></div>
            <div className="col-span-2"><label htmlFor="srt" className="mb-1 block text-sm font-bold">Classement</label>
              <Select id="srt" value={sort} onChange={(e) => setSort(e.target.value as SortMode)}>
                <option value="price">Prix le plus bas</option><option value="compromise">Meilleur compromis prix + trajet (plein de 40 L)</option></Select></div>
          </div>

        </div>

        <div className="min-w-0 space-y-3">
          <div className="h-[22rem] overflow-hidden rounded-xl border border-line lg:h-[28rem]">
            <StationMap items={ranked} origin={origin} radiusKm={radius} selectedId={selected} bestId={best?.station.id ?? null} onSelect={setSelected} />
          </div>
          {ranked.length > 0 && (
            <section aria-label="Classement des stations">
              <h2 className="mb-2 text-base font-extrabold">{ranked.length} station{ranked.length > 1 ? 's' : ''} {fuelLabel(fuel)} disponible{ranked.length > 1 ? 's' : ''} · rayon {radius} km</h2>
              <ol className="space-y-2">
                {ranked.slice(0, 30).map((r, i) => (
                  <li key={r.station.id}>
                    <button onClick={() => setSelected(r.station.id)} className="flex min-h-16 w-full items-center gap-3 rounded-xl border border-line bg-card p-3 text-left hover:bg-surface">
                      <span className="num grid size-8 shrink-0 place-items-center rounded-full bg-petrol text-sm font-extrabold text-ink">{i + 1}</span>
                      <span className="min-w-0 flex-1"><span className="block truncate font-bold">{r.station.city}</span><span className="block truncate text-xs text-muted">{r.station.address}</span>
                        <span className="mt-1 flex flex-wrap gap-1"><OpenBadge s={r.station} /><PriceAge iso={r.updatedAt} /></span></span>
                      <span className="text-right"><span className="num block text-xl font-extrabold">{fmtPriceShort(r.price)}</span><span className="num block text-xs text-muted">{fmtKm(r.distanceKm)}</span></span>
                    </button>
                  </li>))}
              </ol>
            </section>)}
          {outOfStock.length > 0 && (
            <section className="rounded-xl border border-danger/40 bg-danger-bg p-3">
              <button className="flex min-h-12 w-full items-center gap-2 text-left font-extrabold text-danger" aria-expanded={showOut} onClick={() => setShowOut(!showOut)}><Ban className="size-5" aria-hidden />{outOfStock.length} station(s) en rupture de {fuelLabel(fuel)} dans ce rayon (non classées)</button>
              {showOut && <ul className="mt-2 space-y-1 text-sm">{outOfStock.slice(0, 40).map((x) => <li key={x.s.id}><button className="underline" onClick={() => setSelected(x.s.id)}>{x.s.city} — {x.s.address}</button> · <span className="num">{fmtKm(x.d)}</span></li>)}</ul>}
            </section>)}
          <p className="flex items-center gap-1 text-xs text-muted"><Moon className="size-3" aria-hidden />« Automate 24h/24 » : pompe payable par carte en continu (donnée déclarée par la station), pas nécessairement ouverte avec personnel.</p>
        </div>
      </div>
      <StationDetail station={selStation} origin={origin} onClose={() => setSelected(null)} />
    </div>
  )
}

function PriceAge({ iso }: { iso: string | null }) {
  const stale = isStale(iso)
  return <Badge tone={stale ? 'warn' : 'neutral'} icon={stale ? <TriangleAlert className="size-3" aria-hidden /> : undefined}>Prix {ageLabel(iso)}{stale ? ' — ancien' : ''}</Badge>
}
