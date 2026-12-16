import { useMemo } from 'react'
import { CartesianGrid, ComposedChart, Line, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { ArrowDownRight, ArrowRight, ArrowUpRight } from 'lucide-react'
import { FUELS, fuelLabel, type FuelKey } from '../../types/fuel'
import { useAsync } from '../../hooks/useAsync'
import { useLocalState } from '../../hooks/useLocalState'
import { fetchUpdateSeries } from '../../services/fuel/history'
import { apiEnabled } from '../../services/datacarbu/client'
import { fetchApiForecast } from '../../services/datacarbu/series'
import { forecast7, MIN_N_PER_DAY, type Confidence } from '../../services/forecasts/forecast'
import { fmtDate, fmtNum, fmtPrice, fmtPriceShort } from '../../utils/format'
import { Badge, Notice, Panel } from '../../components/ui/ui'
import { AXIS, TOOLTIP } from '../../components/ui/ChartFrame'

const TANK_L = 40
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
  const series = useAsync(() => fetchUpdateSeries(fuel, 30), [fuel])
  const apiFc = useAsync(() => (apiEnabled ? fetchApiForecast(fuel).catch(() => null) : Promise.resolve(null)), [fuel])
  const fc = useMemo(() => apiFc.data ?? (series.data ? forecast7(series.data) : null), [apiFc.data, series.data])
  const hist = useMemo(() => (series.data ?? []).filter((p) => p.n >= MIN_N_PER_DAY).slice(-14), [series.data])
  const last = hist.at(-1)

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
                <dt className="text-sm text-muted">Aujourd'hui · {fuelLabel(fuel)}</dt>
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
