import { useMemo } from 'react'
import { Link } from 'react-router-dom'
import { Bar, BarChart, CartesianGrid, Cell, LabelList, ReferenceLine, ResponsiveContainer, XAxis, YAxis, Tooltip } from 'recharts'
import { ArrowDownRight, ArrowRight, ArrowUpRight, CalendarClock, MapPin } from 'lucide-react'
import { FUELS, fuelLabel, type FuelKey } from '../../types/fuel'
import { useStations } from '../../hooks/useStations'
import { useAsync } from '../../hooks/useAsync'
import { useFleet } from './useFleet'
import { nationalStats, rankStations, regionalStats, ruptureStats } from '../../utils/ranking'
import { computeSavings } from '../../utils/savings'
import { fetchUpdateSeries } from '../../services/fuel/history'
import { forecast7 } from '../../services/forecasts/forecast'
import { fmtEur, fmtNum, fmtPrice, fmtPriceShort, fmtCents, fmtDateTime } from '../../utils/format'
import { Badge, Field, Input, Notice, PageTitle, Panel, ResponsiveTable, Select, Stat } from '../../components/ui/ui'
import { AXIS, ChartFrame, TOOLTIP } from '../../components/ui/ChartFrame'
import { regionCentroid } from '../../utils/regions'

export default function Dashboard() {
  const { snapshot, error, loading } = useStations()
  const [fleet, setFleet] = useFleet()
  const stations = snapshot?.stations
  const nat = useMemo(() => (stations ? nationalStats(stations, fleet.fuel) : null), [stations, fleet.fuel])
  const regions = useMemo(() => (stations ? regionalStats(stations, fleet.fuel) : []), [stations, fleet.fuel])
  const rupt = useMemo(() => (stations ? ruptureStats(stations, fleet.fuel).filter((r) => r.total > 20).slice(0, 5) : []), [stations, fleet.fuel])
  const series = useAsync(() => fetchUpdateSeries(fleet.fuel, 30), [fleet.fuel])
  const fc = useMemo(() => (series.data ? forecast7(series.data) : null), [series.data])
  const regionNames = useMemo(() => [...new Set((stations ?? []).map((s) => s.region))].sort(), [stations])

  const cheapest = useMemo(() => {
    if (!stations) return []
    const c = regionCentroid(stations, fleet.region)
    if (!c) return []
    return rankStations(stations.filter((s) => s.region === fleet.region), { fuel: fleet.fuel, origin: c, radiusKm: 400, access: 'all', sort: 'price' }).slice(0, 5)
  }, [stations, fleet.fuel, fleet.region])

  const refPrice = nat?.avg ?? 0
  const sv = computeSavings({ vehicles: fleet.vehicles, litersPerVehicle: fleet.litersPerVehicle, refPrice, targetPrice: nat?.p10 ?? refPrice })
  const regionRef = regions.find((r) => r.region === fleet.region)

  const timing = !fc ? null : !fc.ok ? { tone: 'warn' as const, text: "Pas de recommandation de timing : historique insuffisant pour estimer la tendance." }
    : fc.confidence === 'low' ? { tone: 'warn' as const, text: `Tendance ${fc.trend === 'up' ? 'haussière' : fc.trend === 'down' ? 'baissière' : 'stable'} mais confiance faible : ne pas modifier vos habitudes de remplissage sur cette seule base.` }
    : fc.trend === 'up' ? { tone: 'warn' as const, text: 'Hausse attendue sur 7 jours : privilégier les pleins en début de période.' }
    : fc.trend === 'down' ? { tone: 'gain' as const, text: 'Baisse attendue sur 7 jours : limiter les pleins aux besoins immédiats et attendre si possible.' }
    : { tone: 'info' as const, text: 'Prix attendus stables : remplir selon vos besoins, en choisissant la station la moins chère.' }

  return (
    <div className="mx-auto max-w-7xl space-y-4">
      <PageTitle title="Tableau de bord carburant" sub="Ce que coûte votre carburant aujourd'hui, où il est moins cher, et quand remplir." />
      {error && <Notice tone="danger" title="Prix officiels indisponibles">{error}</Notice>}

      <Panel title="Votre flotte" actions={<Badge>Modifiable · enregistré sur cet appareil</Badge>}>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <Field label="Véhicules">{(id) => <Input id={id} type="number" min={0} inputMode="numeric" value={fleet.vehicles} onChange={(e) => setFleet({ ...fleet, vehicles: Number(e.target.value) })} />}</Field>
          <Field label="Litres / véhicule / mois">{(id) => <Input id={id} type="number" min={0} inputMode="numeric" value={fleet.litersPerVehicle} onChange={(e) => setFleet({ ...fleet, litersPerVehicle: Number(e.target.value) })} />}</Field>
          <Field label="Carburant">{(id) => <Select id={id} value={fleet.fuel} onChange={(e) => setFleet({ ...fleet, fuel: e.target.value as FuelKey })}>{FUELS.map((f) => <option key={f.key} value={f.key}>{f.label}</option>)}</Select>}</Field>
          <Field label="Région d'intervention">{(id) => <Select id={id} value={fleet.region} onChange={(e) => setFleet({ ...fleet, region: e.target.value })}>{(regionNames.length ? regionNames.filter((r) => r !== 'Non renseignée') : [fleet.region]).map((r) => <option key={r}>{r}</option>)}</Select>}</Field>
        </div>
      </Panel>

      <div className="grid gap-4 lg:grid-cols-3">
        <Panel title={`Dépenses · ${fuelLabel(fleet.fuel)}`} source="computed" className="lg:col-span-2">
          {!nat ? <p className="text-sm text-muted">{loading ? 'Chargement des prix officiels…' : 'Aucun prix disponible.'}</p> : (
            <div className="grid gap-4 sm:grid-cols-3">
              <Stat label="Prix moyen national" value={fmtPrice(nat.avg)} sub={`${fmtNum(nat.n)} stations · médiane ${fmtPriceShort(nat.median)}`} source="computed" />
              <Stat label="Dépense mensuelle estimée" value={fmtEur(sv.monthlySpend)} sub={`${fmtNum(sv.monthlyVolume)} L × prix moyen national`} />
              <Stat label="Dépense annuelle estimée" value={fmtEur(sv.annualSpend)} sub="mensuel × 12" />
            </div>)}
          {nat && <p className="mt-4 rounded-lg bg-gain-bg p-3 text-sm"><b className="text-gain">Économie théorique : jusqu'à {fmtEur(sv.monthlySaving)} par mois ({fmtEur(sv.annualSaving)} par an)</b> si tout le volume était acheté au prix du décile le plus bas ({fmtPrice(nat.p10)}). Estimation indicative, non garantie : elle suppose de pouvoir s'approvisionner partout à ce prix. <Link to="/flotte/simulateur" className="font-bold underline">Affiner dans le simulateur</Link></p>}
        </Panel>

        <Panel title="Quand faire le plein ?" source="forecast">
          {series.loading ? <p className="text-sm text-muted" role="status">Calcul de la tendance…</p> : series.error ? <Notice tone="danger">{series.error}</Notice> : timing && (
            <div className="space-y-3">
              <Notice tone={timing.tone}>{timing.text}</Notice>
              {fc?.ok && <p className="flex items-center gap-2 text-sm">{fc.trend === 'up' ? <ArrowUpRight className="size-5 text-warn" aria-hidden /> : fc.trend === 'down' ? <ArrowDownRight className="size-5 text-gain" aria-hidden /> : <ArrowRight className="size-5" aria-hidden />}Évolution prévue sur 7 jours : <b className="num">{fmtCents(fc.points[6].value - (series.data?.at(-1)?.value ?? 0))}</b></p>}
              <Link to="/flotte/previsions" className="inline-flex min-h-12 items-center gap-2 font-bold text-brand"><CalendarClock className="size-4" aria-hidden />Voir la prévision détaillée</Link>
            </div>)}
        </Panel>
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <ChartFrame title={`Prix moyen par région · ${fuelLabel(fleet.fuel)}`} source="computed"
          howTo="Chaque barre = prix moyen des stations de la région. Plus la barre est longue, plus le carburant y est cher. Ligne = moyenne nationale."
          summary={regions.length ? `${regions[0].region} est la région la plus chère (${fmtPrice(regions[0].avg)}), ${regions.at(-1)!.region} la moins chère (${fmtPrice(regions.at(-1)!.avg)}).` : 'Aucune donnée.'}
          table={{ headers: ['Région', 'Prix moyen €/L', 'Stations', 'Écart au national'], rows: regions.map((r) => [r.region, fmtPriceShort(r.avg), r.n, fmtCents(r.gapToNational)]) }}
          footnote={`Prix en vigueur d'après le flux instantané. Récupéré le ${fmtDateTime(snapshot?.fetchedAt)}.`}>
          <ResponsiveContainer>
            <BarChart data={regions} layout="vertical" margin={{ left: 0, right: 48 }}>
              <CartesianGrid horizontal={false} stroke="#2a3530" />
              <XAxis type="number" domain={['dataMin - 0.03', 'dataMax + 0.02']} tickFormatter={(v: number) => v.toFixed(2)} tick={AXIS} />
              <YAxis type="category" dataKey="region" width={130} tick={AXIS} interval={0} />
              <Tooltip {...TOOLTIP} formatter={(v) => [fmtPrice(Number(v)), 'Prix moyen']} />
              {nat && <ReferenceLine x={nat.avg} stroke="#f4f7f5" strokeDasharray="4 3" />}
              <Bar dataKey="avg" radius={[0, 4, 4, 0]}>
                {regions.map((r) => <Cell key={r.region} fill={r.region === fleet.region ? '#35e08a' : r.gapToNational > 0.01 ? '#f5b83d' : '#a9b5af'} />)}
                <LabelList dataKey="avg" position="right" formatter={(v) => fmtPriceShort(Number(v))} style={{ fontSize: 11, fill: '#f4f7f5', fontWeight: 700 }} />
              </Bar>
            </BarChart>
          </ResponsiveContainer>
        </ChartFrame>

        <div className="space-y-4">
          <Panel title={`Où faire le plein en ${fleet.region}`} source="official" actions={<Link to="/carte" className="inline-flex min-h-12 items-center gap-1 text-sm font-bold text-brand"><MapPin className="size-4" aria-hidden />Ouvrir la carte</Link>}>
            {regionRef && <p className="mb-2 text-sm">Moyenne régionale <b className="num">{fmtPrice(regionRef.avg)}</b> ({fmtCents(regionRef.gapToNational)} vs national).</p>}
            {cheapest.length ? <ResponsiveTable caption={`Cinq stations ${fuelLabel(fleet.fuel)} les moins chères en ${fleet.region}`} rowKey={(r) => r.station.id}
              rows={cheapest} columns={[
                { header: 'Station', primary: true, cell: (r) => `${r.station.city} — ${r.station.address}` },
                { header: 'Prix', cell: (r) => <b>{fmtPrice(r.price)}</b> },
                { header: 'Mise à jour du prix', cell: (r) => fmtDateTime(r.updatedAt) },
                { header: 'Écart à la moyenne régionale', cell: (r) => (regionRef ? fmtCents(r.price - regionRef.avg) : '—') },
              ]} /> : <p className="text-sm text-muted">Aucune station disponible.</p>}
            <p className="mt-2 text-xs text-muted">Stations en rupture exclues. Classement par prix sur toute la région, sans tenir compte de votre position.</p>
          </Panel>
          <Panel title="Ruptures temporaires déclarées" source="official">
            {rupt.length ? <ResponsiveTable caption={`Régions avec le plus de ruptures de ${fuelLabel(fleet.fuel)}`} rowKey={(r) => r.region} rows={rupt} columns={[
              { header: 'Région', primary: true, cell: (r) => r.region },
              { header: 'Stations en rupture', cell: (r) => `${r.temp} / ${r.total}` },
              { header: 'Part', cell: (r) => <Badge tone={r.rate > 0.1 ? 'danger' : r.rate > 0.03 ? 'warn' : 'neutral'}>{(r.rate * 100).toFixed(1)} %</Badge> },
            ]} /> : <p className="text-sm text-muted">Pas de données.</p>}
          </Panel>
        </div>
      </div>
    </div>
  )
}
