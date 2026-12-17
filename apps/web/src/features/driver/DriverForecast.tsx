import { useDeferredValue, useMemo, useState, type KeyboardEvent } from 'react'
import { CartesianGrid, ComposedChart, Line, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { ArrowDownRight, ArrowRight, ArrowUpRight, MapPin, Search, X } from 'lucide-react'
import { FUELS, fuelLabel, type FuelKey } from '../../types/fuel'
import { useStations } from '../../hooks/useStations'
import { useLocalState } from '../../hooks/useLocalState'
import { useNationalForecast } from '../../hooks/useNationalForecast'
import type { Confidence } from '../../services/forecasts/forecast'
import { rankStations } from '../../utils/ranking'
import { ageLabel, fmtDate, fmtKm, fmtNum, fmtPrice, fmtPriceShort, isStale } from '../../utils/format'
import { Badge, Button, Notice, Panel } from '../../components/ui/ui'
import { AXIS, TOOLTIP } from '../../components/ui/ChartFrame'
import { indexStations, isZone, searchPlaces, tankChange, verdictFor, type Zone } from './forecastView'

const TANK_L = 40
/** Rayon autour de la ville ou de l'adresse choisie pour les prix « près de chez vous » */
const LOCAL_KM = 10
const CONF: Record<Confidence, string> = { high: 'Fiabilité élevée', medium: 'Fiabilité moyenne', low: 'Fiabilité faible' }

const weekday = (iso: string) => new Intl.DateTimeFormat('fr-FR', { weekday: 'long', timeZone: 'Europe/Paris' }).format(new Date(iso + 'T12:00:00Z'))

const TONE = {
  up: { Icon: ArrowUpRight, box: 'border-warn/50 bg-warn-bg', ring: 'bg-warn text-on-brand' },
  down: { Icon: ArrowDownRight, box: 'border-edge bg-surface', ring: 'bg-card text-ink border-2 border-edge' },
  flat: { Icon: ArrowRight, box: 'border-edge bg-surface', ring: 'bg-card text-ink border-2 border-edge' },
} as const

export default function DriverForecast() {
  const [fuel, setFuel] = useLocalState<FuelKey>('carbulis.fuel', 'gazole')
  const { snapshot } = useStations()
  const [rawZone, setZone] = useLocalState<Zone | null>('carbulis.fc.zone2', null)
  const zone = isZone(rawZone) ? rawZone : null
  const [attempt, setAttempt] = useState(0)
  const { fc, hist, last, loading, error } = useNationalForecast(fuel, attempt)

  // Recherche d'un lieu (motif ARIA « combobox »)
  const [q, setQ] = useState('')
  const [focus, setFocus] = useState(false)
  const [active, setActive] = useState(-1)
  const dq = useDeferredValue(q)
  const index = useMemo(() => (snapshot ? indexStations(snapshot.stations) : []), [snapshot])
  const suggestions = useMemo(() => searchPlaces(index, dq), [index, dq])
  const open = focus && q.trim().length >= 2
  const choose = (z: Zone) => { setZone(z); setQ(''); setActive(-1); setFocus(false) }
  const onSearchKey = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'ArrowDown') { e.preventDefault(); setFocus(true); setActive((i) => Math.min(i + 1, suggestions.length - 1)) }
    else if (e.key === 'ArrowUp') { e.preventDefault(); setActive((i) => Math.max(i - 1, 0)) }
    else if (e.key === 'Enter' && open && suggestions[active]) { e.preventDefault(); choose(suggestions[active].zone) }
    else if (e.key === 'Escape') { setFocus(false); setActive(-1) }
  }
  const onFuelKey = (e: KeyboardEvent<HTMLDivElement>) => {
    const step = e.key === 'ArrowRight' || e.key === 'ArrowDown' ? 1 : e.key === 'ArrowLeft' || e.key === 'ArrowUp' ? -1 : 0
    if (!step) return
    e.preventDefault()
    const i = FUELS.findIndex((f) => f.key === fuel)
    setFuel(FUELS[(i + step + FUELS.length) % FUELS.length].key)
  }

  // Prix autour du lieu choisi : stations ouvertes, au prix officiel de moins de 72 h
  const near = useMemo(() => {
    if (!snapshot || !zone) return null
    const all = rankStations(snapshot.stations, { fuel, origin: zone, radiusKm: LOCAL_KM, access: 'open', sort: 'price' })
    const fresh = all.filter((r) => !isStale(r.updatedAt))
    return { n: fresh.length, ignored: all.length - fresh.length, avg: fresh.length ? fresh.reduce((a, x) => a + x.price, 0) / fresh.length : 0, best: fresh[0] }
  }, [snapshot, zone, fuel])

  const chart = useMemo(() => {
    const rows: Record<string, number | string | undefined>[] = hist.map((p) => ({ date: p.date, hist: +p.value.toFixed(3) }))
    if (fc?.ok && last) {
      rows[rows.length - 1].fc = +last.value.toFixed(3)
      fc.points.forEach((p) => rows.push({ date: p.date, fc: +p.value.toFixed(3) }))
    }
    return rows
  }, [hist, fc, last])

  const ready = fc?.ok && fc.points.length >= 7 && last ? { fc, last } : null
  const week = ready?.fc.points[6]
  const delta = ready && week ? week.value - ready.last.value : 0
  const lowest = ready ? ready.fc.points.reduce((m, p) => (p.value < m.value ? p : m)) : null
  const verdict = ready ? verdictFor(ready.fc.trend, ready.fc.confidence) : null
  const tone = verdict ? TONE[verdict.tone] : null
  const change = tankChange(delta, TANK_L)

  return (
    <div className="mx-auto max-w-5xl space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-extrabold">Prévision</h1>
        <fieldset className="min-w-0">
          <legend className="sr-only">Carburant</legend>
          <div className="-mx-1 flex gap-2 overflow-x-auto px-1 pb-1" role="radiogroup" aria-label="Carburant" onKeyDown={onFuelKey}>
            {FUELS.map((f) => (
              <button key={f.key} role="radio" aria-checked={fuel === f.key} tabIndex={fuel === f.key ? 0 : -1} onClick={() => setFuel(f.key)}
                className={`min-h-12 shrink-0 rounded-full border-2 px-5 text-base ${fuel === f.key ? 'border-brand bg-brand font-extrabold text-on-brand' : 'border-edge bg-transparent font-semibold'}`}>{f.label}</button>))}
          </div>
        </fieldset>
      </div>

      <div className="relative" onBlur={(e) => { if (!e.currentTarget.contains(e.relatedTarget as Node | null)) { setFocus(false); setActive(-1) } }}>
        <label htmlFor="zone" className="sr-only">Ville ou adresse</label>
        <Search className="pointer-events-none absolute left-4 top-7 size-5 -translate-y-1/2 text-muted" aria-hidden />
        <input id="zone" type="search" role="combobox" aria-autocomplete="list" aria-expanded={open} aria-controls="zone-list"
          aria-activedescendant={open && active >= 0 ? `zone-opt-${active}` : undefined}
          value={q} onChange={(e) => { setQ(e.target.value); setFocus(true); setActive(-1) }} onFocus={() => setFocus(true)} onKeyDown={onSearchKey}
          placeholder="Ville ou adresse : où voulez-vous faire le plein ?" autoComplete="off"
          className="min-h-14 w-full rounded-full border-2 border-edge bg-card pl-12 pr-4 text-base text-ink placeholder:text-muted" />
        {open && suggestions.length > 0 && (
          <ul id="zone-list" role="listbox" aria-label="Résultats de la recherche" className="absolute inset-x-0 top-full z-20 mt-2 overflow-hidden rounded-2xl border border-edge bg-card shadow-lg shadow-black/40">
            {suggestions.map((s, i) => (
              <li key={s.key} id={`zone-opt-${i}`} role="option" aria-selected={i === active}
                onMouseDown={(e) => e.preventDefault()} onClick={() => choose(s.zone)}
                className={`flex min-h-14 cursor-pointer items-center gap-3 px-4 hover:bg-surface ${i === active ? 'bg-surface ring-2 ring-inset ring-brand' : ''}`}>
                <MapPin className="size-5 shrink-0 text-muted" aria-hidden />
                <span className="min-w-0"><span className="block truncate font-bold">{s.title}</span><span className="block truncate text-sm text-muted">{s.sub}</span></span>
              </li>))}
          </ul>)}
        {open && suggestions.length === 0 && (
          <div role="status" className="absolute inset-x-0 top-full z-20 mt-2 rounded-2xl border border-edge bg-card px-4 py-3 text-base text-muted">
            {snapshot ? `Aucun résultat pour « ${q.trim()} ».` : 'Chargement des stations…'}
          </div>)}
      </div>

      {zone && near ? (
        <section className="rounded-2xl border border-edge bg-surface p-4" aria-label={`Prix près de ${zone.label}`}>
          <div className="flex items-start justify-between gap-3">
            <h2 className="flex items-center gap-2 text-lg font-extrabold"><MapPin className="size-5 shrink-0 text-muted" aria-hidden /><span>Près de {zone.label}</span></h2>
            <button type="button" onClick={() => setZone(null)} className="inline-flex min-h-12 shrink-0 items-center gap-1 rounded-full border border-edge px-4 text-base font-bold hover:bg-card"><X className="size-4" aria-hidden />Effacer</button>
          </div>
          <p role="status" className="sr-only">{near.n} station{near.n > 1 ? 's' : ''} {fuelLabel(fuel)} ouverte{near.n > 1 ? 's' : ''} dans {LOCAL_KM} km autour de {zone.label}.</p>
          {near.n > 0 && near.best ? (
            <dl className="mt-3 grid grid-cols-2 gap-x-4 gap-y-3 sm:grid-cols-3">
              <div><dt className="text-base text-muted">Prix moyen · {fuelLabel(fuel)}</dt><dd className="num text-2xl font-extrabold">{fmtPriceShort(near.avg)}<span className="ml-1 text-base font-bold text-muted">€/L</span></dd></div>
              <div><dt className="text-base text-muted">Le moins cher</dt><dd className="num text-2xl font-extrabold">{fmtPriceShort(near.best.price)}<span className="ml-1 text-base font-bold text-muted">€/L</span></dd><dd className="text-base text-muted">{near.best.station.city} · {fmtKm(near.best.distanceKm)}</dd><dd className="text-base text-muted">Prix {ageLabel(near.best.updatedAt)}</dd></div>
              <div className="col-span-2 sm:col-span-1"><dt className="text-base text-muted">Stations ouvertes dans {LOCAL_KM} km</dt><dd className="num text-2xl font-extrabold">{near.n}</dd></div>
            </dl>
          ) : (
            <p className="mt-2 text-base text-muted">Aucune station {fuelLabel(fuel)} ouverte avec un prix récent dans {LOCAL_KM} km.</p>
          )}
          {near.ignored > 0 && <p className="mt-2 text-base text-muted">{near.ignored} station{near.ignored > 1 ? 's' : ''} au prix de plus de 72 h non comptée{near.ignored > 1 ? 's' : ''}.</p>}
          <p className="mt-3 text-base text-muted">Prix officiels du moment. La prévision ci-dessous est celle de toute la France, pas de votre secteur.</p>
        </section>
      ) : (
        <p className="flex items-center gap-2 text-base text-muted"><MapPin className="size-5 shrink-0" aria-hidden />Prévision pour toute la France. Cherchez une ville pour voir les prix près de chez vous.</p>
      )}

      {loading && <p role="status" className="text-base text-muted">Calcul de la prévision…</p>}
      {error && <Notice tone="danger" title="Historique indisponible" action={<Button variant="secondary" className="self-center" onClick={() => setAttempt((a) => a + 1)}>Réessayer</Button>}>{error} Aucune prévision n'est affichée.</Notice>}
      {fc && !fc.ok && (
        <Notice tone="warn" title="Prévision non disponible" action={<Button variant="secondary" className="self-center" onClick={() => setAttempt((a) => a + 1)}>Réessayer</Button>}>
          {fc.reason}{last && <> Dernier relevé : <b className="num">{fmtPrice(last.value)}</b> ({fmtDate(last.date)}).</>}
        </Notice>)}

      {ready && week && verdict && tone && lowest && (
        <>
          <section className={`rounded-3xl border-2 p-5 md:p-7 ${tone.box}`} aria-label={`Prévision ${fuelLabel(fuel)}`}>
            <div className="flex items-center gap-4">
              <span className={`grid size-16 shrink-0 place-items-center rounded-full ${tone.ring}`} aria-hidden><tone.Icon className="size-9" strokeWidth={2.5} /></span>
              <div>
                <h2 className="text-3xl font-extrabold leading-tight text-balance md:text-4xl">{verdict.title}</h2>
                <p className="mt-1 text-lg text-muted">{verdict.text}</p>
                <p className="mt-2"><Badge tone={verdict.cautious ? 'warn' : 'neutral'}>{CONF[ready.fc.confidence]}</Badge></p>
              </div>
            </div>

            <dl className="mt-6 grid grid-cols-2 gap-4 border-t border-line pt-5">
              <div>
                <dt className="text-base text-muted">Aujourd'hui · {fuelLabel(fuel)} · France</dt>
                <dd className="num mt-1 text-4xl font-extrabold leading-none md:text-5xl">{fmtPriceShort(ready.last.value)}<span className="ml-1 text-lg font-bold text-muted">€/L</span></dd>
                <dd className="mt-1 text-base text-muted">Relevé du {fmtDate(ready.last.date)}</dd>
              </div>
              <div>
                <dt className="text-base text-muted">Dans 7 jours (estimé)</dt>
                <dd className="num mt-1 text-4xl font-extrabold leading-none md:text-5xl">{fmtPriceShort(week.value)}<span className="ml-1 text-lg font-bold text-muted">€/L</span></dd>
              </div>
            </dl>

            <p className="mt-5 text-lg">
              {change.direction === 'same'
                ? <>Pour un plein de {TANK_L} L, <b>le coût reste quasi identique</b>.</>
                : <>Un plein de {TANK_L} L coûtera environ <b className="num">{fmtNum(change.euros, 2)} €</b> {change.direction === 'more' ? 'de plus' : 'de moins'} d'ici 7 jours.</>}
            </p>
            <p className="mt-3 text-base text-muted">Estimation Carbulis à partir des relevés officiels récents : ce n'est pas un prix garanti.</p>
          </section>

          <div className="grid gap-5 lg:grid-cols-[1fr_20rem]">
            <Panel title="Évolution du prix" source="forecast">
              <div className="h-60 md:h-72" role="img" aria-label={`Prix du ${fuelLabel(fuel)} : ${fmtPrice(ready.last.value)} au dernier relevé, ${fmtPrice(week.value)} estimé dans 7 jours. Les valeurs jour par jour sont dans la liste à côté.`}>
                <ResponsiveContainer>
                  <ComposedChart data={chart} margin={{ left: 0, right: 12, top: 8 }}>
                    <CartesianGrid stroke="var(--color-line)" vertical={false} />
                    <XAxis dataKey="date" tickFormatter={(d) => fmtDate(String(d))} tick={AXIS} minTickGap={24} />
                    <YAxis domain={['auto', 'auto']} tickFormatter={(x: number) => x.toFixed(2)} tick={AXIS} width={44} />
                    <Tooltip {...TOOLTIP} labelFormatter={(d) => fmtDate(String(d))} formatter={(x) => fmtPrice(Number(x))} />
                    <Line type="monotone" isAnimationActive={false} dataKey="hist" name="Relevé" stroke="var(--color-ink)" strokeWidth={3} dot={false} />
                    <Line type="monotone" isAnimationActive={false} dataKey="fc" name="Prévu" stroke="var(--color-warn)" strokeWidth={3} strokeDasharray="7 4" dot={false} />
                    <ReferenceLine x={ready.last.date} stroke="var(--color-muted)" strokeDasharray="2 2" />
                  </ComposedChart>
                </ResponsiveContainer>
              </div>
              <p className="mt-2 flex flex-wrap gap-x-6 gap-y-1 text-base text-muted">
                <span className="inline-flex items-center gap-2"><span className="inline-block w-8 border-t-4 border-ink" aria-hidden />Relevés officiels</span>
                <span className="inline-flex items-center gap-2"><span className="inline-block w-8 border-t-4 border-dashed border-warn" aria-hidden />Prévision</span>
              </p>
            </Panel>

            <Panel title="Les 7 prochains jours">
              <ol className="-my-1 divide-y divide-line">
                {ready.fc.points.map((p) => (
                  <li key={p.date} className="flex min-h-12 items-center justify-between gap-3 py-2">
                    <span className="min-w-0">
                      <span className="block font-bold capitalize">{weekday(p.date)}</span>
                      {p.date === lowest.date && ready.fc.trend !== 'flat' && <Badge>Le plus bas</Badge>}
                    </span>
                    <span className="num text-xl font-extrabold">{fmtPriceShort(p.value)}</span>
                  </li>))}
              </ol>
            </Panel>
          </div>
        </>
      )}
    </div>
  )
}
