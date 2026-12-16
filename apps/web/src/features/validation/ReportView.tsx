import { Badge, SourceTag } from '../../components/ui/ui'
import { REPORT_STATUS_LABEL, type Report } from './reports'
import { DEMO_CLIENTS } from '../../data/demo/clients'
import { fmtCents, fmtDateTime, fmtEur, fmtPrice } from '../../utils/format'

export default function ReportView({ r }: { r: Report }) {
  const c = DEMO_CLIENTS.find((x) => x.id === r.clientId)
  return (
    <article className="space-y-4">
      <header className="flex flex-wrap items-center gap-2">
        <h2 className="text-xl font-extrabold">Rapport hebdomadaire — {c?.name} — {r.week}</h2>
        <Badge tone={r.status === 'validated' ? 'gain' : r.status === 'review' ? 'warn' : 'neutral'}>{REPORT_STATUS_LABEL[r.status]}</Badge>
        {r.origin === 'demo' && <SourceTag kind="demo" />}
      </header>
      <section><h3 className="font-extrabold">Résumé de la semaine</h3><p className="text-sm">{r.summary}</p></section>
      <section>
        <h3 className="mb-1 font-extrabold">Chiffres clés</h3>
        <dl className="grid gap-3 sm:grid-cols-4 text-sm">
          <div><dt className="text-muted">Prix moyen national <SourceTag kind="official" /></dt><dd className="num text-lg font-extrabold">{r.metrics.avgPrice ? fmtPrice(r.metrics.avgPrice) : 'n/d'}</dd></div>
          <div><dt className="text-muted">Écart de la région</dt><dd className="num text-lg font-extrabold">{r.metrics.regionGap != null ? fmtCents(r.metrics.regionGap) : 'n/d'}</dd></div>
          <div><dt className="text-muted">Dépense mensuelle (démo)</dt><dd className="num text-lg font-extrabold">{fmtEur(r.metrics.monthlySpend)}</dd></div>
          <div><dt className="text-muted">Économie potentielle (théorique)</dt><dd className="num text-lg font-extrabold text-gain">{fmtEur(r.metrics.potentialSaving)} / mois</dd></div>
        </dl>
        <p className="mt-1 text-sm">Évolution des prix : tendance <b>{r.metrics.trend}</b> (prévision Carbulis, non officielle).</p>
      </section>
      <section><h3 className="font-extrabold">Anomalies régionales</h3>{r.anomalies.length ? <ul className="list-disc pl-5 text-sm">{r.anomalies.map((a) => <li key={a}>{a}</li>)}</ul> : <p className="text-sm text-muted">Aucune anomalie détectée.</p>}</section>
      <section><h3 className="font-extrabold">Recommandations</h3><ul className="list-disc pl-5 text-sm">{r.recommendations.map((a) => <li key={a}>{a}</li>)}</ul></section>
      <section><h3 className="font-extrabold">Commentaire de l'agent</h3><p className="whitespace-pre-wrap rounded-lg bg-surface p-3 text-sm">{r.agentComment}</p></section>
      <section><h3 className="font-extrabold">Historique</h3><ul className="text-sm">{r.history.map((h, i) => <li key={i} className="num">{fmtDateTime(h.at)} — {h.action} · {h.by}</li>)}</ul></section>
    </article>
  )
}
