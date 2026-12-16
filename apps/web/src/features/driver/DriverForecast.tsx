import { useMemo, useState } from 'react'
import { CartesianGrid, ComposedChart, Line, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { ArrowDownRight, ArrowRight, ArrowUpRight, MapPin, Search, X } from 'lucide-react'
import { FUELS, fuelLabel, type FuelKey } from '../../types/fuel'
import { useAsync } from '../../hooks/useAsync'
import { useStations } from '../../hooks/useStations'
import { useLocalState } from '../../hooks/useLocalState'
import { fetchUpdateSeries } from '../../services/fuel/history'
import { apiEnabled } from '../../services/datacarbu/client'
import { fetchApiForecast } from '../../services/datacarbu/series'
import { forecast7, MIN_N_PER_DAY, type Confidence } from '../../services/forecasts/forecast'
import { rankStations } from '../../utils/ranking'
import { fmtDate, fmtKm, fmtNum, fmtPrice, fmtPriceShort } from '../../utils/format'
import { Badge, Notice, Panel } from '../../components/ui/ui'
import { AXIS, TOOLTIP } from '../../components/ui/ChartFrame'

const TANK_L = 40
/** Rayon autour de la ville ou de l'adresse choisie pour les prix « près de chez vous » */
const LOCAL_KM = 10

/** Lieu choisi par le conducteur : sert aux prix actuels autour de lui. La prévision, elle, reste nationale. */
interface Zone { label: string; lat: number; lon: number }
interface Suggestion { key: string; title: string; sub: string; zone: Zone }

const norm = (t: string) => t.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim()
const CONF: Record<Confidence, string> = { high: 'Fiabilité élevée', medium: 'Fiabilité moyenne', low: 'Fiabilité faible' }

const weekday = (iso: string) => new Intl.DateTimeFormat('fr-FR', { weekday: 'long', timeZone: 'Europe/Paris' }).format(new Date(iso + 'T12:00:00Z'))
const eur = (v: number) => `${v > 0 ? '+' : v < 0 ? '−' : ''}${fmtNum(Math.abs(v), 2)} €`

const VERDICT = {
  up: { Icon: ArrowUpRight, title: 'Faites le plein maintenant', text: "Le prix devrait monter d'ici 7 jours.", box: 'border-warn/50 bg-warn-bg', ring: 'bg-warn text-on-brand' },
  down: { Icon: ArrowDownRight, title: 'Vous pouvez patienter', text: "Le prix devrait baisser d'ici 7 jours.", box: 'border-brand/50 bg-gain-bg', ring: 'bg-brand text-on-brand' },
  flat: { Icon: ArrowRight, title: 'Pas d’urgence', text: 'Le prix devrait rester stable cette semaine.', box: 'border-line bg-surface', ring: 'bg-card text-ink border border-edge' },
} as const

export default function DriverForecast() {
  const [fuel, setFuel] = useLocalState<FuelKey>('carbulis.fuel', 'gazole')
  const { snapshot } = useStations()
  const [zone, setZone] = useLocalState<Zone | null>('carbulis.fc.zone2', null)
  const [q, setQ] = useState('')
  const [focus, setFocus] = useState(false)
  // Prévision nationale (API DATACarbu si disponible, sinon calcul local) : les données officielles ne permettent pas mieux.
  const series = useAsync(() => fetchUpdateSeries(fuel, 30), [fuel])
  const apiFc = useAsync(() => (apiEnabled ? fetchApiForecast(fuel).catch(() => null) : Promise.resolve(null)), [fuel])
  const fc = useMemo(() => apiFc.data ?? (series.data ? forecast7(series.data) : null), [apiFc.data, series.data])
  const hist = useMemo(() => (series.data ?? []).filter((p) => p.n >= MIN_N_PER_DAY).slice(-14), [series.data])
  const last = hist.at(-1)

  const suggestions = useMemo<Suggestion[]>(() => {
    const n = norm(q)
    if (!snapshot || n.length < 2) return []
    const cities = new Map<string, Suggestion & { rank: number; count: number; lat: number; lon: number }>()
    const streets: Suggestion[] = []
    for (const s of snapshot.stations) {
      const city = norm(s.city)
      const hit = city.startsWith(n) ? 0 : city.includes(n) || s.postcode.startsWith(n) ? 1 : -1
      if (hit >= 0) {
        const key = `${s.city}|${s.department}`
        const prev = cities.get(key)
        if (prev) { prev.count++; prev.lat += s.lat; prev.lon += s.lon }
        else cities.set(key, { key, title: s.city, sub: `${s.department} · ${s.region}`, zone: { label: s.city, lat: 0, lon: 0 }, rank: hit, count: 1, lat: s.lat, lon: s.lon })
      } else if (streets.length < 3 && norm(s.address).includes(n)) {
        streets.push({ key: s.id, title: s.address, sub: `${s.city} · ${s.region}`, zone: { label: `${s.address}, ${s.city}`, lat: s.lat, lon: s.lon } })
      }
    }
    const top = [...cities.values()].sort((a, b) => a.rank - b.rank || b.count - a.count).slice(0, 5)
      .map(({ lat, lon, count, key, title, sub, zone }) => ({ key, title, sub, zone: { ...zone, lat: lat / count, lon: lon / count } }))
    return [...top, ...streets]
  }, [q, snapshot])
  const near = useMemo(() => {
    if (!snapshot || !zone) return null
    const r = rankStations(snapshot.stations, { fuel, origin: zone, radiusKm: LOCAL_KM, access: 'all', sort: 'price' })
    return { n: r.length, avg: r.length ? r.reduce((a, x) => a + x.price, 0) / r.length : 0, best: r[0] }
  }, [snapshot, zone, fuel])
  const choose = (z: Zone) => { setZone(z); setQ(''); setFocus(false) }

  const chart = useMemo(() => {
    const rows: Record<string, number | string | undefined>[] = hist.map((p) => ({ date: p.date, hist: +p.value.toFixed(3) }))
    if (fc?.ok && last) {
      rows[rows.length - 1].fc = +last.value.toFixed(3)
      fc.points.forEach((p) => rows.push({ date: p.date, fc: +p.value.toFixed(3) }))
    }
    return rows
  }, [hist, fc, last])

  const ready = fc?.ok && last ? { fc, last } : null
  const week = ready?.fc.points[6]
  const delta = ready && week ? week.value - ready.last.value : 0
  const cheapest = ready ? ready.fc.points.reduce((m, p) => (p.value < m.value ? p : m)) : null
  const v = ready ? VERDICT[ready.fc.trend] : null

  return (
    <div className="mx-auto max-w-5xl space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-extrabold">Prévision</h1>
        <fieldset className="min-w-0">
          <legend className="sr-only">Carburant</legend>
          <div className="-mx-1 flex gap-2 overflow-x-auto px-1 pb-1" role="radiogroup">
            {FUELS.map((f) => (
              <button key={f.key} role="radio" aria-checked={fuel === f.key} onClick={() => setFuel(f.key)}
                className={`min-h-12 shrink-0 rounded-full border-2 px-5 text-base ${fuel === f.key ? 'border-brand bg-brand font-extrabold text-on-brand' : 'border-edge bg-transparent font-semibold'}`}>{f.label}</button>))}
          </div>
        </fieldset>
      </div>

      <div className="relative">
        <label htmlFor="zone" className="sr-only">Ville ou adresse</label>
        <Search className="pointer-events-none absolute left-4 top-1/2 size-5 -translate-y-1/2 text-muted" aria-hidden />
        <input id="zone" type="search" value={q} onChange={(e) => { setQ(e.target.value); setFocus(true) }} onFocus={() => setFocus(true)} onBlur={() => setTimeout(() => setFocus(false), 150)}
          onKeyDown={(e) => { if (e.key === 'Escape') setFocus(false) }}
          placeholder="Ville ou adresse : où voulez-vous faire le plein ?" autoComplete="off" aria-controls="zone-list" aria-expanded={focus && suggestions.length > 0}
          className="min-h-14 w-full rounded-full border-2 border-edge bg-card pl-12 pr-4 text-base text-ink placeholder:text-muted" />
        {focus && q.trim().length >= 2 && (
          <ul id="zone-list" aria-label="Résultats de la recherche" className="absolute inset-x-0 top-full z-20 mt-2 overflow-hidden rounded-2xl border border-line bg-card shadow-lg shadow-black/40">
            {suggestions.map((s) => (
              <li key={s.key}>
                <button type="button" onMouseDown={(e) => e.preventDefault()} onClick={() => choose(s.zone)} className="flex min-h-14 w-full items-center gap-3 px-4 text-left hover:bg-surface">
                  <MapPin className="size-5 shrink-0 text-muted" aria-hidden />
                  <span className="min-w-0"><span className="block truncate font-bold">{s.title}</span><span className="block truncate text-sm text-muted">{s.sub}</span></span>
                </button>
              </li>))}
            {suggestions.length === 0 && <li className="px-4 py-3 text-sm text-muted">{snapshot ? `Aucun résultat pour « ${q.trim()} ».` : 'Chargement des stations…'}</li>}
          </ul>)}
      </div>

      {zone && near ? (
        <section className="rounded-2xl border border-line bg-surface p-4" aria-label={`Prix près de ${zone.label}`} aria-live="polite">
          <div className="flex items-start justify-between gap-3">
            <h2 className="flex items-center gap-2 text-lg font-extrabold"><MapPin className="size-5 shrink-0 text-muted" aria-hidden /><span>Près de {zone.label}</span></h2>
            <button type="button" onClick={() => setZone(null)} className="inline-flex min-h-10 shrink-0 items-center gap-1 rounded-full border border-edge px-3 text-sm font-bold hover:bg-card"><X className="size-4" aria-hidden />Effacer</button>
          </div>
          {near.n > 0 && near.best ? (
            <dl className="mt-3 grid grid-cols-2 gap-x-4 gap-y-3 sm:grid-cols-3">
              <div><dt className="text-sm text-muted">Prix moyen · {fuelLabel(fuel)}</dt><dd className="num text-2xl font-extrabold">{fmtPriceShort(near.avg)}<span className="ml-1 text-base font-bold text-muted">€/L</span></dd></div>
              <div><dt className="text-sm text-muted">Le moins cher</dt><dd className="num text-2xl font-extrabold">{fmtPriceShort(near.best.price)}<span className="ml-1 text-base font-bold text-muted">€/L</span></dd><dd className="truncate text-sm text-muted">{near.best.station.city} · {fmtKm(near.best.distanceKm)}</dd></div>
              <div className="col-span-2 sm:col-span-1"><dt className="text-sm text-muted">Stations dans {LOCAL_KM} km</dt><dd className="num text-2xl font-extrabold">{near.n}</dd></div>
            </dl>
          ) : (
            <p className="mt-2 text-base text-muted">Aucune station {fuelLabel(fuel)} disponible dans {LOCAL_KM} km.</p>
          )}
          <p className="mt-3 text-sm text-muted">Prix officiels du moment. La prévision ci-dessous est celle de toute la France.</p>
        </section>
      ) : (
        <p className="flex items-center gap-2 text-base text-muted"><MapPin className="size-5" aria-hidden />Prévision pour toute la France. Cherchez une ville pour voir les prix près de chez vous.</p>
      )}

      {series.loading && <p role="status" className="text-sm text-muted">Calcul de la prévision…</p>}
      {series.error && <Notice tone="danger" title="Historique indisponible">{series.error} Aucune prévision n'est affichée.</Notice>}
      {fc && !fc.ok && <Notice tone="warn" title="Prévision non disponible">{fc.reason}</Notice>}

      {ready && week && v && cheapest && (
        <>
          <section className={`rounded-3xl border-2 p-5 md:p-7 ${v.box}`} aria-label={`Prévision ${fuelLabel(fuel)}`}>
            <div className="flex items-center gap-4">
              <span className={`grid size-16 shrink-0 place-items-center rounded-full ${v.ring}`} aria-hidden><v.Icon className="size-9" strokeWidth={2.5} /></span>
              <div>
                <h2 className="text-3xl font-extrabold leading-tight text-balance md:text-4xl">{v.title}</h2>
                <p className="mt-1 text-lg text-muted">{v.text}</p>
              </div>
            </div>

            <dl className="mt-6 grid grid-cols-2 gap-4 border-t border-line pt-5">
              <div>
                <dt className="text-sm text-muted">Aujourd'hui · {fuelLabel(fuel)} · France</dt>
                <dd className="num mt-1 text-4xl font-extrabold leading-none md:text-5xl">{fmtPriceShort(ready.last.value)}<span className="ml-1 text-lg font-bold text-muted">€/L</span></dd>
              </div>
              <div>
                <dt className="text-sm text-muted">Dans 7 jours</dt>
                <dd className="num mt-1 text-4xl font-extrabold leading-none md:text-5xl">{fmtPriceShort(week.value)}<span className="ml-1 text-lg font-bold text-muted">€/L</span></dd>
              </div>
            </dl>

            <p className="mt-5 text-lg">
              {ready.fc.trend === 'flat'
                ? <>Pour un plein de {TANK_L} L, <b>le coût reste quasi identique</b>.</>
                : <>Pour un plein de {TANK_L} L : <b className="num">{eur(delta * TANK_L)}</b> d'ici 7 jours.</>}
            </p>
          </section>

          <div className="grid gap-5 lg:grid-cols-[1fr_20rem]">
            <Panel title="Évolution du prix" source="forecast">
              <div className="h-60 md:h-72" role="img" aria-label={`Prix du ${fuelLabel(fuel)} : ${fmtPrice(ready.last.value)} aujourd'hui, ${fmtPrice(week.value)} prévu dans 7 jours.`}>
                <ResponsiveContainer>
                  <ComposedChart data={chart} margin={{ left: 0, right: 12, top: 8 }}>
                    <CartesianGrid stroke="#2a3530" vertical={false} />
                    <XAxis dataKey="date" tickFormatter={(d) => fmtDate(String(d))} tick={AXIS} minTickGap={24} />
                    <YAxis domain={['auto', 'auto']} tickFormatter={(x: number) => x.toFixed(2)} tick={AXIS} width={44} />
                    <Tooltip {...TOOLTIP} labelFormatter={(d) => fmtDate(String(d))} formatter={(x) => fmtPrice(Number(x))} />
                    <Line type="monotone" isAnimationActive={false} dataKey="hist" name="Relevé" stroke="#f4f7f5" strokeWidth={3} dot={false} />
                    <Line type="monotone" isAnimationActive={false} dataKey="fc" name="Prévu" stroke="#f5b83d" strokeWidth={3} strokeDasharray="7 4" dot={false} />
                    <ReferenceLine x={ready.last.date} stroke="#a9b5af" strokeDasharray="2 2" />
                  </ComposedChart>
                </ResponsiveContainer>
              </div>
              <p className="mt-2 flex flex-wrap gap-x-5 gap-y-1 text-sm text-muted">
                <span><b className="text-ink">━</b> Relevés officiels</span>
                <span><b className="text-warn">╍</b> Prévision</span>
              </p>
            </Panel>

            <Panel title="Les 7 prochains jours">
              <ol className="-my-1 divide-y divide-line">
                {ready.fc.points.map((p) => {
                  const lowest = p.date === cheapest.date && ready.fc.trend !== 'flat'
                  return (
                    <li key={p.date} className="flex min-h-12 items-center justify-between gap-3 py-2">
                      <span className="min-w-0">
                        <span className="block font-bold capitalize">{weekday(p.date)}</span>
                        {lowest && <Badge tone="gain">Le plus bas</Badge>}
                      </span>
                      <span className="num text-xl font-extrabold">{fmtPriceShort(p.value)}</span>
                    </li>)
                })}
              </ol>
            </Panel>
          </div>

          <p className="text-sm text-muted">
            <Badge>{CONF[ready.fc.confidence]}</Badge>
            <span className="ml-2">Estimation Carbulis à partir des relevés officiels récents : ce n'est pas un prix garanti.</span>
          </p>
        </>
      )}
    </div>
  )
}
