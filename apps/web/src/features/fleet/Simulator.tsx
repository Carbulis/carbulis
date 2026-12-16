import { useEffect, useMemo, useState } from 'react'
import { TriangleAlert } from 'lucide-react'
import { FUELS, fuelLabel, type FuelKey } from '../../types/fuel'
import { useStations } from '../../hooks/useStations'
import { useFleet } from './useFleet'
import { nationalStats, rankStations } from '../../utils/ranking'
import { regionCentroid } from '../../utils/regions'
import { computeSavings } from '../../utils/savings'
import { fmtCents, fmtEur, fmtNum, fmtPrice } from '../../utils/format'
import { Button, Field, Input, Notice, PageTitle, Panel, Select, Stat } from '../../components/ui/ui'

interface Scn { source: string; target: number }

export default function Simulator() {
  const { snapshot } = useStations()
  const [fleet, setFleet] = useFleet()
  const [ref, setRef] = useState<number | null>(null)
  const [a, setA] = useState<Scn>({ source: 'manual', target: 0 })
  const [b, setB] = useState<Scn>({ source: 'manual', target: 0 })
  const [touched, setTouched] = useState(false)

  const stations = snapshot?.stations
  const nat = useMemo(() => (stations ? nationalStats(stations, fleet.fuel) : null), [stations, fleet.fuel])
  const top = useMemo(() => {
    if (!stations) return []
    const c = regionCentroid(stations, fleet.region)
    return c ? rankStations(stations.filter((s) => s.region === fleet.region), { fuel: fleet.fuel, origin: c, radiusKm: 500, access: 'all', sort: 'price' }).slice(0, 15) : []
  }, [stations, fleet.fuel, fleet.region])

  // Valeurs initiales issues des vraies données ; ne s'écrasent plus après modification par l'utilisateur
  useEffect(() => {
    if (touched || !nat) return
    setRef(+nat.avg.toFixed(3))
    if (top[0]) setA({ source: top[0].station.id, target: top[0].price })
    setB({ source: 'manual', target: +(nat.avg - 0.05).toFixed(3) })
  }, [nat, top, touched])

  const refP = ref ?? 0
  const base = { vehicles: fleet.vehicles, litersPerVehicle: fleet.litersPerVehicle, refPrice: refP }
  const ra = computeSavings({ ...base, targetPrice: a.target })
  const rb = computeSavings({ ...base, targetPrice: b.target })
  const touch = () => setTouched(true)

  const Scenario = ({ label, s, set, r }: { label: string; s: Scn; set: (v: Scn) => void; r: ReturnType<typeof computeSavings> }) => (
    <Panel title={label} source="computed">
      <div className="space-y-3">
        <Field label="Prix de la station (scénario)" hint="Choisissez une station réelle de votre région ou saisissez un prix.">{(id) => (
          <Select id={id} value={s.source} onChange={(e) => { touch(); const st = top.find((t) => t.station.id === e.target.value); set(st ? { source: st.station.id, target: st.price } : { ...s, source: 'manual' }) }}>
            <option value="manual">Prix saisi manuellement</option>
            {top.map((t) => <option key={t.station.id} value={t.station.id}>{t.station.city} — {t.station.address.slice(0, 28)} · {fmtPrice(t.price)}</option>)}
          </Select>)}</Field>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Prix cible (€/L)">{(id) => <Input id={id} type="number" step="0.001" min={0} inputMode="decimal" value={s.target} onChange={(e) => { touch(); set({ source: 'manual', target: Number(e.target.value) }) }} />}</Field>
          <Field label="Économie par litre (€/L)">{(id) => <Input id={id} type="number" step="0.001" inputMode="decimal" value={+(refP - s.target).toFixed(3)} onChange={(e) => { touch(); set({ source: 'manual', target: +(refP - Number(e.target.value)).toFixed(3) }) }} />}</Field>
        </div>
        <div className="grid grid-cols-2 gap-3 rounded-lg bg-gain-bg p-3">
          <Stat label="Économie mensuelle" value={fmtEur(r.monthlySaving)} tone={r.monthlySaving > 0 ? 'gain' : r.monthlySaving < 0 ? 'danger' : 'neutral'} />
          <Stat label="Économie annuelle" value={fmtEur(r.annualSaving)} tone={r.annualSaving > 0 ? 'gain' : r.annualSaving < 0 ? 'danger' : 'neutral'} />
        </div>
        <p className="text-sm">Dépense mensuelle avec ce prix : <b className="num">{fmtEur(r.targetMonthlySpend)}</b> · annuelle : <b className="num">{fmtEur(r.targetAnnualSpend)}</b></p>
        {r.monthlySaving < 0 && <p className="flex items-center gap-1 text-sm font-bold text-danger"><TriangleAlert className="size-4" aria-hidden />Ce scénario coûte plus cher que la référence.</p>}
      </div>
    </Panel>
  )

  return (
    <div className="mx-auto max-w-7xl space-y-4">
      <PageTitle title="Simulateur d'économies" sub="Chiffrez ce que représenterait un changement de prix d'approvisionnement. Les résultats se mettent à jour à chaque modification." />
      <Notice tone="warn" title="Économie théorique, non garantie">Le simulateur suppose que tout le volume est acheté au prix cible. Prix, disponibilité, détours et frais de déplacement réels peuvent réduire ou annuler le gain.</Notice>

      <Panel title="Votre flotte et votre prix de référence">
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <Field label="Nombre de véhicules">{(id) => <Input id={id} type="number" min={0} inputMode="numeric" value={fleet.vehicles} onChange={(e) => { touch(); setFleet({ ...fleet, vehicles: Number(e.target.value) }) }} />}</Field>
          <Field label="Litres / véhicule / mois">{(id) => <Input id={id} type="number" min={0} inputMode="numeric" value={fleet.litersPerVehicle} onChange={(e) => { touch(); setFleet({ ...fleet, litersPerVehicle: Number(e.target.value) }) }} />}</Field>
          <Field label="Carburant">{(id) => <Select id={id} value={fleet.fuel} onChange={(e) => { setTouched(false); setFleet({ ...fleet, fuel: e.target.value as FuelKey }) }}>{FUELS.map((f) => <option key={f.key} value={f.key}>{f.label}</option>)}</Select>}</Field>
          <Field label="Prix de référence (€/L)" hint={nat ? `Moyenne nationale ${fuelLabel(fleet.fuel)} : ${fmtPrice(nat.avg)}` : 'Chargement du prix officiel…'}>{(id) => <Input id={id} type="number" step="0.001" min={0} inputMode="decimal" value={ref ?? ''} onChange={(e) => { touch(); setRef(Number(e.target.value)) }} />}</Field>
        </div>
        {nat && <Button variant="secondary" className="mt-3" onClick={() => { setRef(+nat.avg.toFixed(3)); touch() }}>Utiliser la moyenne nationale ({fmtPrice(nat.avg)})</Button>}
        <div className="mt-4 grid gap-4 sm:grid-cols-3">
          <Stat label="Volume total" value={`${fmtNum(ra.monthlyVolume)} L / mois`} sub={`${fmtNum(ra.monthlyVolume * 12)} L / an`} />
          <Stat label="Dépenses mensuelles (référence)" value={fmtEur(ra.monthlySpend)} />
          <Stat label="Dépenses annuelles (référence)" value={fmtEur(ra.annualSpend)} />
        </div>
      </Panel>

      <div className="grid gap-4 lg:grid-cols-2"><Scenario label="Scénario A" s={a} set={setA} r={ra} /><Scenario label="Scénario B" s={b} set={setB} r={rb} /></div>

      <Panel title="Comparaison des deux scénarios" source="computed">
        <table className="w-full text-sm"><caption className="sr-only">Comparaison des scénarios A et B</caption>
          <thead><tr className="text-left text-xs uppercase text-muted"><th scope="col" className="py-1">Indicateur</th><th scope="col">Scénario A</th><th scope="col">Scénario B</th><th scope="col">Écart B − A</th></tr></thead>
          <tbody className="num">
            {([['Prix cible', fmtPrice(a.target), fmtPrice(b.target), fmtCents(b.target - a.target)], ['Économie mensuelle', fmtEur(ra.monthlySaving), fmtEur(rb.monthlySaving), fmtEur(rb.monthlySaving - ra.monthlySaving)], ['Économie annuelle', fmtEur(ra.annualSaving), fmtEur(rb.annualSaving), fmtEur(rb.annualSaving - ra.annualSaving)]] as string[][]).map((r) => <tr key={r[0]} className="border-t border-line/60">{r.map((c, i) => i === 0 ? <th key={i} scope="row" className="py-2 text-left font-bold">{c}</th> : <td key={i} className="py-2 font-semibold">{c}</td>)}</tr>)}
          </tbody></table>
        <p className="mt-2 text-sm font-bold">{ra.annualSaving === rb.annualSaving ? 'Les deux scénarios sont équivalents.' : `Le scénario ${ra.annualSaving > rb.annualSaving ? 'A' : 'B'} est plus favorable de ${fmtEur(Math.abs(ra.annualSaving - rb.annualSaving))} par an (théorique).`}</p>
      </Panel>
    </div>
  )
}
