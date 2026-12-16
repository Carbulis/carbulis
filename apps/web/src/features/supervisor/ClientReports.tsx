import { useEffect, useMemo, useState } from 'react'
import { FilePlus2, Send, ShieldCheck } from 'lucide-react'
import { DEMO_CLIENTS } from '../../data/demo/clients'
import { buildReport, loadReports, saveReports, REPORT_STATUS_LABEL, type Report } from '../validation/reports'
import ReportView from '../validation/ReportView'
import { useStations } from '../../hooks/useStations'
import { useAuth } from '../auth/AuthContext'
import { fetchUpdateSeries } from '../../services/fuel/history'
import { forecast7 } from '../../services/forecasts/forecast'
import { Badge, Button, Field, Modal, Notice, PageTitle, Panel, Select } from '../../components/ui/ui'
import { useToast } from '../../components/ui/Toast'
import { fmtDateTime } from '../../utils/format'

export default function ClientReports() {
  const { snapshot } = useStations()
  const { user } = useAuth()
  const toast = useToast()
  const by = user?.name ?? 'Inconnu'
  const [clientId, setClientId] = useState(DEMO_CLIENTS[0].id)
  const [reports, setReports] = useState<Report[]>(loadReports)
  const [sel, setSel] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [confirm, setConfirm] = useState(false)
  useEffect(() => { saveReports(reports) }, [reports])

  const mine = useMemo(() => reports.filter((r) => r.clientId === clientId).sort((a, b) => b.createdAt.localeCompare(a.createdAt)), [reports, clientId])
  const cur = mine.find((r) => r.id === sel) ?? mine[0]
  const client = DEMO_CLIENTS.find((c) => c.id === clientId)!
  const upd = (id: string, patch: Partial<Report>, action?: string) => setReports((rs) => rs.map((r) => r.id === id ? { ...r, ...patch, history: action ? [...r.history, { at: new Date().toISOString(), by, action }] : r.history } : r))

  async function generate() {
    if (!snapshot) { toast('Prix officiels indisponibles : impossible de préparer un rapport sans données.', 'warn'); return }
    setBusy(true)
    try {
      const series = await fetchUpdateSeries(client.fuel, 30).catch(() => null)
      const r = buildReport(client, snapshot.stations, series ? forecast7(series) : null, by)
      setReports((rs) => [r, ...rs]); setSel(r.id); toast('Brouillon préparé à partir des données officielles. À relire avant validation.', 'info')
    } finally { setBusy(false) }
  }
  const editable = cur && cur.status !== 'validated'

  return (
    <div className="mx-auto max-w-6xl space-y-4">
      <PageTitle title="Rapports clients" sub="Préparez, modifiez, puis validez le rapport hebdomadaire. Un rapport n'est visible du client qu'après validation humaine." />
      <Panel>
        <div className="flex flex-wrap items-end gap-3">
          <Field label="Client (démonstration)" className="min-w-64">{(id) => <Select id={id} value={clientId} onChange={(e) => { setClientId(e.target.value); setSel(null) }}>{DEMO_CLIENTS.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</Select>}</Field>
          <Button onClick={generate} disabled={busy}><FilePlus2 className="size-4" aria-hidden />{busy ? 'Préparation…' : 'Préparer le rapport de la semaine'}</Button>
        </div>
        {mine.length > 0 && <div className="mt-3 flex flex-wrap gap-2" role="group" aria-label="Rapports du client">{mine.map((r) => <Button key={r.id} variant={cur?.id === r.id ? 'primary' : 'secondary'} onClick={() => setSel(r.id)}>{r.week} · {REPORT_STATUS_LABEL[r.status]}</Button>)}</div>}
      </Panel>

      {!cur ? <Notice>Aucun rapport pour ce client. Préparez-en un.</Notice> : (
        <div className="grid gap-4 lg:grid-cols-[1fr_22rem]">
          <Panel><ReportView r={cur} /></Panel>
          <div className="space-y-4">
            <Panel title="Préparation et validation">
              {editable ? (
                <div className="space-y-3">
                  <Field label="Résumé">{(id) => <textarea id={id} className="min-h-24 w-full rounded-lg border border-line p-2 text-sm" value={cur.summary} onChange={(e) => upd(cur.id, { summary: e.target.value })} />}</Field>
                  <Field label="Recommandations (une par ligne)">{(id) => <textarea id={id} className="min-h-28 w-full rounded-lg border border-line p-2 text-sm" value={cur.recommendations.join('\n')} onChange={(e) => upd(cur.id, { recommendations: e.target.value.split('\n').filter(Boolean) })} />}</Field>
                  <Field label="Commentaire de l'agent">{(id) => <textarea id={id} className="min-h-24 w-full rounded-lg border border-line p-2 text-sm" value={cur.agentComment} onChange={(e) => upd(cur.id, { agentComment: e.target.value })} />}</Field>
                  {cur.status === 'draft' && <Button variant="secondary" className="w-full" onClick={() => { upd(cur.id, { status: 'review' }, 'Soumis à validation'); toast('Rapport soumis à validation.', 'info') }}><Send className="size-4" aria-hidden />Soumettre à validation</Button>}
                  {cur.status === 'review' && <Button className="w-full" onClick={() => setConfirm(true)}><ShieldCheck className="size-4" aria-hidden />Valider et publier au client</Button>}
                  <Button variant="ghost" className="w-full" onClick={() => upd(cur.id, { status: 'draft' }, 'Remis en brouillon')} disabled={cur.status === 'draft'}>Remettre en brouillon</Button>
                </div>) : <p className="text-sm">Rapport validé le {fmtDateTime(cur.history.at(-1)?.at)} — consultable par le client. Il n'est plus modifiable.</p>}
            </Panel>
            <Badge tone="info">Aucun envoi e-mail automatique</Badge>
          </div>
        </div>)}
      <Modal open={confirm} onClose={() => setConfirm(false)} title="Valider le rapport"
        footer={<><Button variant="secondary" onClick={() => setConfirm(false)}>Annuler</Button><Button onClick={() => { if (cur) upd(cur.id, { status: 'validated' }, 'Validé (publié dans l’espace client)'); setConfirm(false); toast('Rapport validé : visible dans l’espace du client. Aucun e-mail n’a été envoyé.') }}>Confirmer la validation</Button></>}>
        <p className="text-sm">Vous attestez avoir relu le rapport. Il devient visible dans l'espace du client. Aucun message externe n'est envoyé par cette application.</p>
      </Modal>
    </div>
  )
}
