import { useMemo, useState } from 'react'
import { CartesianGrid, Legend, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { FUELS, fuelLabel, type FuelKey } from '../../types/fuel'
import { useStations } from '../../hooks/useStations'
import { useAsync } from '../../hooks/useAsync'
import { useLocalState } from '../../hooks/useLocalState'
import { fetchUpdateSeries, SERIES_CAVEAT } from '../../services/fuel/history'
import { readLocalSnapshots } from '../../services/fuel/stations'
import { fmtCents, fmtDate, fmtPrice, fmtPriceShort } from '../../utils/format'
import { Badge, Field, Notice, PageTitle, Panel, Select, Stat } from '../../components/ui/ui'
import { AXIS, ChartFrame, TOOLTIP } from '../../components/ui/ChartFrame'
import { MIN_N_PER_DAY } from '../../services/forecasts/forecast'

const COLORS = ['#f4f7f5', '#f5b83d', '#35e08a']
const avg = (v: number[]) => (v.length ? v.reduce((a, b) => a + b, 0) / v.length : null)

export default function History() {
  const { snapshot } = useStations()
  const [fuel, setFuel] = useLocalState<FuelKey>('carbulis.hist.fuel', 'gazole')
  const [days, setDays] = useLocalState('carbulis.hist.days', 14)
  const [regs, setRegs] = useState<string[]>([])
  const regionNames = useMemo(() => [...new Set((snapshot?.stations ?? []).map((s) => s.region))].sort(), [snapshot])

  const nat = useAsync(() => fetchUpdateSeries(fuel, days * 2), [fuel, days])
  const regSeries = useAsync(() => Promise.all(regs.map((r) => fetchUpdateSeries(fuel, days, r))), [fuel, days, regs.join('|')])

  const cutoff = new Date(Date.now() - days * 86400000).toISOString().slice(0, 10)
  const all = (nat.data ?? []).filter((p) => p.n >= MIN_N_PER_DAY)
  const cur = all.filter((p) => p.date >= cutoff)
  const prev = all.filter((p) => p.date < cutoff)
  const a = avg(cur.map((p) => p.value)), b = avg(prev.map((p) => p.value))
  const first = cur[0], last = cur.at(-1)

  const regionChart = useMemo(() => {
    if (!regSeries.data) return []
    const dates = new Set<string>()
    regSeries.data.forEach((s) => s.forEach((p) => p.n >= 20 && dates.add(p.date)))
    return [...dates].sort().map((d) => {
      const row: Record<string, number | string> = { date: d }
      regs.forEach((r, i) => { const p = regSeries.data![i].find((x) => x.date === d); if (p && p.n >= 20) row[r] = +p.value.toFixed(3) })
      return row
    })
  }, [regSeries.data, regs])

  const local = readLocalSnapshots().filter((p) => p.avg[fuel] != null)

  return (
    <div className="mx-auto max-w-7xl space-y-4">
      <PageTitle title="Historique des prix" sub="Évolution des prix relevés, par carburant et par période, avec comparaison de périodes et de régions." />
      <Notice tone="warn" title="À savoir avant d'interpréter ces courbes">{SERIES_CAVEAT} Seuls les jours avec au moins {MIN_N_PER_DAY} relevés nationaux sont tracés.</Notice>

      <Panel>
        <div className="grid gap-3 sm:grid-cols-3">
          <Field label="Carburant">{(id) => <Select id={id} value={fuel} onChange={(e) => setFuel(e.target.value as FuelKey)}>{FUELS.map((f) => <option key={f.key} value={f.key}>{f.label}</option>)}</Select>}</Field>
          <Field label="Période" hint="La période précédente de même durée sert à la comparaison.">{(id) => <Select id={id} value={days} onChange={(e) => setDays(Number(e.target.value))}><option value={7}>7 derniers jours</option><option value={14}>14 derniers jours</option><option value={21}>21 derniers jours</option><option value={30}>30 derniers jours</option></Select>}</Field>
          <Field label="Comparer des régions (jusqu'à 3)" hint="Ctrl/Cmd + clic pour en choisir plusieurs.">{(id) => (
            <select id={id} multiple size={4} value={regs} onChange={(e) => setRegs([...e.target.selectedOptions].map((o) => o.value).slice(0, 3))} className="w-full rounded-lg border border-line bg-card p-1 text-sm">
              {regionNames.filter((r) => r !== 'Non renseignée').map((r) => <option key={r}>{r}</option>)}</select>)}</Field>
        </div>
      </Panel>

      {nat.error && <Notice tone="danger" title="Historique indisponible">{nat.error}</Notice>}
      {nat.loading && <p role="status" className="text-sm text-muted">Chargement de l'historique officiel…</p>}

      {nat.data && (
        <>
          <ChartFrame title={`Prix moyen ${fuelLabel(fuel)} par jour de relevé — ${days} jours`} source="computed"
            howTo="Chaque point = prix moyen des relevés datés de ce jour. Une courbe qui descend signifie des prix plus bas relevés récemment."
            summary={cur.length >= 2 ? `Du ${fmtDate(first.date)} (${fmtPrice(first.value)}) au ${fmtDate(last!.date)} (${fmtPrice(last!.value)}) : ${fmtCents(last!.value - first.value)}.` : 'Pas assez de jours fiables sur cette période.'}
            table={{ headers: ['Date', 'Prix moyen €/L', 'Relevés (n)'], rows: cur.map((p) => [fmtDate(p.date), fmtPriceShort(p.value), p.n]) }}
            footnote="n = nombre de relevés du jour : plus il est élevé, plus le point est représentatif.">
            <ResponsiveContainer>
              <LineChart data={cur} margin={{ left: 0, right: 12, top: 8 }}>
                <CartesianGrid stroke="#2a3530" vertical={false} />
                <XAxis dataKey="date" tickFormatter={fmtDate} tick={AXIS} minTickGap={24} />
                <YAxis domain={['auto', 'auto']} tickFormatter={(v: number) => v.toFixed(2)} tick={AXIS} width={44} />
                <Tooltip {...TOOLTIP} labelFormatter={(d) => fmtDate(String(d))} formatter={(v, _n, p) => [`${fmtPrice(Number(v))} (n = ${p.payload.n})`, 'Prix moyen']} />
                <Line type="monotone" dataKey="value" stroke="#f4f7f5" strokeWidth={3} dot={{ r: 3 }} name="Prix moyen" />
              </LineChart>
            </ResponsiveContainer>
          </ChartFrame>

          <Panel title="Comparaison de deux périodes" source="computed">
            {a != null && b != null ? (
              <div className="grid gap-4 sm:grid-cols-3">
                <Stat label={`Les ${days} derniers jours`} value={fmtPrice(a)} sub={`${cur.length} jours fiables`} />
                <Stat label={`Les ${days} jours précédents`} value={fmtPrice(b)} sub={`${prev.length} jours fiables`} />
                <Stat label="Écart" value={<span className="flex items-center gap-2">{fmtCents(a - b)}<Badge tone={a - b > 0.005 ? 'warn' : a - b < -0.005 ? 'gain' : 'neutral'}>{a - b > 0.005 ? 'Hausse' : a - b < -0.005 ? 'Baisse' : 'Stable'}</Badge></span>} tone={a - b > 0.005 ? 'warn' : a - b < -0.005 ? 'gain' : 'neutral'} />
              </div>) : <p className="text-sm text-muted">Pas assez de jours fiables sur l'une des deux périodes (la source ne conserve pas d'archive complète). Réduisez la durée.</p>}
          </Panel>
        </>)}

      {regs.length > 0 && (
        <ChartFrame title={`Régions comparées · ${fuelLabel(fuel)}`} source="computed"
          howTo="Une courbe par région. Seuls les jours avec au moins 20 relevés régionaux sont tracés ; des trous sont normaux."
          summary={regSeries.loading ? 'Chargement…' : `${regs.length} région(s) comparée(s) sur ${days} jours.`}
          table={{ headers: ['Date', ...regs], rows: regionChart.map((r) => [fmtDate(String(r.date)), ...regs.map((g) => (r[g] != null ? fmtPriceShort(Number(r[g])) : '—'))]) }}>
          <ResponsiveContainer>
            <LineChart data={regionChart} margin={{ left: 0, right: 12, top: 8 }}>
              <CartesianGrid stroke="#2a3530" vertical={false} />
              <XAxis dataKey="date" tickFormatter={(d) => fmtDate(String(d))} tick={AXIS} minTickGap={24} />
              <YAxis domain={['auto', 'auto']} tickFormatter={(v: number) => v.toFixed(2)} tick={AXIS} width={44} />
              <Tooltip {...TOOLTIP} labelFormatter={(d) => fmtDate(String(d))} formatter={(v) => fmtPrice(Number(v))} />
              <Legend />
              {regs.map((r, i) => <Line key={r} type="monotone" dataKey={r} stroke={COLORS[i]} strokeWidth={3} strokeDasharray={i === 1 ? '6 3' : i === 2 ? '2 3' : undefined} dot={false} connectNulls />)}
            </LineChart>
          </ResponsiveContainer>
        </ChartFrame>)}

      <Panel title="Relevés Carbulis sur cet appareil" source="computed">
        <p className="text-sm text-muted">À chaque actualisation (max. 1/heure), l'application mémorise la moyenne nationale du flux instantané sur cet appareil. {local.length < 2 ? "Pas encore assez de relevés : revenez dans quelques heures." : `${local.length} relevés mémorisés.`}</p>
        {local.length >= 2 && (
          <ul className="mt-2 grid gap-1 text-sm sm:grid-cols-2">{local.slice(-8).reverse().map((p) => <li key={p.t} className="num flex justify-between border-b border-line/60 py-1"><span>{new Date(p.t).toLocaleString('fr-FR', { dateStyle: 'short', timeStyle: 'short' })}</span><b>{fmtPrice(p.avg[fuel]!)}</b></li>)}</ul>)}
      </Panel>
    </div>
  )
}
