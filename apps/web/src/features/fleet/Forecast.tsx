import { useMemo } from 'react'
import { Area, CartesianGrid, ComposedChart, Legend, Line, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { ArrowDownRight, ArrowRight, ArrowUpRight } from 'lucide-react'
import { FUELS, fuelLabel, type FuelKey } from '../../types/fuel'
import { useStations } from '../../hooks/useStations'
import { useAsync } from '../../hooks/useAsync'
import { useLocalState } from '../../hooks/useLocalState'
import { fetchUpdateSeries, SERIES_CAVEAT } from '../../services/fuel/history'
import { apiEnabled } from '../../services/datacarbu/client'
import { fetchApiForecast } from '../../services/datacarbu/series'
import { forecast7, MIN_N_PER_DAY, MIN_POINTS } from '../../services/forecasts/forecast'
import { nationalStats } from '../../utils/ranking'
import { fmtCents, fmtDate, fmtPrice, fmtPriceShort } from '../../utils/format'
import { Badge, Field, Notice, PageTitle, Panel, Select, Stat } from '../../components/ui/ui'
import { AXIS, ChartFrame, TOOLTIP } from '../../components/ui/ChartFrame'

const CONF = { high: ['gain', 'Élevée'], medium: ['warn', 'Moyenne'], low: ['danger', 'Faible'] } as const

export default function Forecast() {
  const { snapshot } = useStations()
  const [fuel, setFuel] = useLocalState<FuelKey>('carbulis.fc.fuel', 'gazole')
  const series = useAsync(() => fetchUpdateSeries(fuel, 30), [fuel])
  // Prévision du jour calculée par l'API DATACarbu si elle est configurée ; sinon (ou en cas d'échec) calcul local.
  const apiFc = useAsync(() => (apiEnabled ? fetchApiForecast(fuel).catch(() => null) : Promise.resolve(null)), [fuel])
  const fc = useMemo(() => (apiFc.data ?? (series.data ? forecast7(series.data) : null)), [apiFc.data, series.data])
  const now = useMemo(() => (snapshot ? nationalStats(snapshot.stations, fuel) : null), [snapshot, fuel])
  const hist = (series.data ?? []).filter((p) => p.n >= MIN_N_PER_DAY).slice(-14)
  const last = hist.at(-1)

  const data = useMemo(() => {
    const rows: Record<string, number | string | number[] | undefined>[] = hist.map((p) => ({ date: p.date, hist: +p.value.toFixed(3) }))
    if (fc?.ok && last) {
      rows[rows.length - 1].fc = +last.value.toFixed(3)
      fc.points.forEach((p) => rows.push({ date: p.date, fc: +p.value.toFixed(3), band: [+p.low.toFixed(3), +p.high.toFixed(3)] }))
    }
    return rows
  }, [hist, fc, last])

  const Trend = fc?.trend === 'up' ? ArrowUpRight : fc?.trend === 'down' ? ArrowDownRight : ArrowRight
  const delta = fc?.ok && last ? fc.points[6].value - last.value : 0

  return (
    <div className="mx-auto max-w-7xl space-y-4">
      <PageTitle title="Prévision à 7 jours" sub="Estimation Carbulis de l'évolution du prix moyen, calculée à partir des relevés officiels récents." />
      <Notice tone="warn" title="Prévision Carbulis — pas une donnée officielle">Une prévision est une estimation fondée sur la tendance passée ; elle ne tient compte ni du cours du pétrole ni d'événements externes. Ne pas la présenter comme un prix garanti.</Notice>
      <Panel><div className="max-w-xs"><Field label="Carburant">{(id) => <Select id={id} value={fuel} onChange={(e) => setFuel(e.target.value as FuelKey)}>{FUELS.map((f) => <option key={f.key} value={f.key}>{f.label}</option>)}</Select>}</Field></div></Panel>

      {series.loading && <p role="status" className="text-sm text-muted">Calcul en cours…</p>}
      {series.error && <Notice tone="danger" title="Données historiques indisponibles">{series.error} Aucune prévision n'est affichée.</Notice>}

      {fc && !fc.ok && <Notice tone="warn" title="Prévision non disponible">{fc.reason}</Notice>}

      {fc && (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <Panel><Stat label="Prix moyen actuel" value={fmtPrice(now?.avg)} sub="Moyenne du flux instantané officiel" source="computed" /></Panel>
          <Panel><Stat label="Dans 7 jours (prévu)" value={fc.ok ? fmtPrice(fc.points[6].value) : 'n/d'} sub={fc.ok ? `Intervalle 80 % : ${fmtPriceShort(fc.points[6].low)} – ${fmtPriceShort(fc.points[6].high)}` : 'données insuffisantes'} source="forecast" /></Panel>
          <Panel><div className="flex items-center gap-3"><Trend className={`size-8 ${fc.trend === 'up' ? 'text-warn' : fc.trend === 'down' ? 'text-gain' : ''}`} aria-hidden /><Stat label="Tendance" value={fc.ok ? (fc.trend === 'up' ? 'Hausse' : fc.trend === 'down' ? 'Baisse' : 'Stable') : 'n/d'} sub={fc.ok ? fmtCents(delta) + ' sur 7 jours' : undefined} tone={fc.trend === 'up' ? 'warn' : fc.trend === 'down' ? 'gain' : 'neutral'} /></div></Panel>
          <Panel><p className="text-xs font-bold uppercase tracking-wide text-muted">Niveau de confiance</p><div className="mt-1"><Badge tone={CONF[fc.confidence][0]}>{fc.ok ? CONF[fc.confidence][1] : 'Insuffisant'}</Badge></div><p className="mt-1 text-xs text-muted">{fc.usedPoints} jours fiables utilisés</p></Panel>
        </div>)}

      {fc?.ok && (
        <ChartFrame title={`${fuelLabel(fuel)} : historique et prévision`} source="forecast"
          howTo="Trait plein = relevés officiels. Trait orange pointillé et zone orange = prévision Carbulis et son intervalle de confiance à 80 %."
          summary={`Prévision : ${fmtPrice(fc.points[6].value)} dans 7 jours (${fmtCents(delta)} vs dernier relevé), tendance ${fc.trend === 'up' ? 'haussière' : fc.trend === 'down' ? 'baissière' : 'stable'}.`}
          table={{ headers: ['Date', 'Type', 'Prix €/L', 'Intervalle bas', 'Intervalle haut'], rows: [...hist.map((p) => [fmtDate(p.date), 'Relevé officiel', fmtPriceShort(p.value), '', '']), ...fc.points.map((p) => [fmtDate(p.date), 'Prévision', fmtPriceShort(p.value), fmtPriceShort(p.low), fmtPriceShort(p.high)])] }}>
          <ResponsiveContainer>
            <ComposedChart data={data} margin={{ left: 0, right: 12, top: 8 }}>
              <CartesianGrid stroke="#2a3530" vertical={false} />
              <XAxis dataKey="date" tickFormatter={(d) => fmtDate(String(d))} tick={AXIS} minTickGap={20} />
              <YAxis domain={['auto', 'auto']} tickFormatter={(v: number) => v.toFixed(2)} tick={AXIS} width={44} />
              <Tooltip {...TOOLTIP} labelFormatter={(d) => fmtDate(String(d))} formatter={(v) => (Array.isArray(v) ? `${fmtPriceShort(v[0])} – ${fmtPriceShort(v[1])}` : fmtPrice(Number(v)))} />
              <Legend />
              <Area dataKey="band" name="Intervalle 80 %" stroke="none" fill="#f5b83d" fillOpacity={0.15} />
              <Line type="monotone" isAnimationActive={false} dataKey="hist" name="Relevés officiels" stroke="#f4f7f5" strokeWidth={3} dot={{ r: 3 }} />
              <Line type="monotone" isAnimationActive={false} dataKey="fc" name="Prévision Carbulis" stroke="#f5b83d" strokeWidth={3} strokeDasharray="7 4" dot={{ r: 3, fill: '#0b0f0d' }} />
              {last && <ReferenceLine x={last.date} stroke="#a9b5af" strokeDasharray="2 2" label={{ value: 'Dernier relevé', fontSize: 11, fill: '#a9b5af' }} />}
            </ComposedChart>
          </ResponsiveContainer>
        </ChartFrame>)}

      <Panel title="Méthode et limites">
        <ul className="list-disc space-y-1 pl-5 text-sm">
          <li><b>Données :</b> relevés officiels du flux quotidien, un point par jour, uniquement les jours avec ≥ {MIN_N_PER_DAY} relevés, 14 derniers jours au plus.</li>
          <li><b>Calcul :</b> régression linéaire pondérée (poids décroissant pour les jours anciens), tendance amortie sur 7 jours ; intervalle à 80 % = ± 1,28 × écart-type des résidus × √(jours).</li>
          <li><b>Confiance :</b> « moyenne » si ≥ 9 jours fiables et dispersion &lt; 2,5 %, sinon « faible ». Jamais « élevée » tant que l'historique n'est pas une vraie série archivée (voir limite ci-dessous).</li>
          <li><b>Refus de prévoir :</b> en dessous de {MIN_POINTS} jours fiables, aucune prévision n'est produite.</li>
          <li><b>Limite :</b> {SERIES_CAVEAT}</li>
        </ul>
      </Panel>
    </div>
  )
}
