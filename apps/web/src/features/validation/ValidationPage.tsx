import { useEffect, useState } from 'react'
import { Check, Eye, Pencil, ShieldCheck, X } from 'lucide-react'
import { PRIORITY_LABEL, STATUS_LABEL, decide, loadDecisions, loadProposals, type Priority, type Proposal, type ProposalStatus } from './store'
import { DEMO_CLIENTS } from '../../data/demo/clients'
import { Badge, Button, Field, Input, Modal, Notice, PageTitle, Panel, SourceTag } from '../../components/ui/ui'
import { useAuth } from '../auth/AuthContext'
import { useToast } from '../../components/ui/Toast'
import { fmtDateTime, fmtEur } from '../../utils/format'

const clientName = (id: string) => DEMO_CLIENTS.find((c) => c.id === id)?.name ?? id
const tone = (s: ProposalStatus) => (s === 'validated' ? 'gain' : s === 'refused' ? 'danger' : s === 'modified' ? 'warn' : 'info') as 'gain' | 'danger' | 'warn' | 'info'
const ptone = (p: Priority) => (p === 'high' ? 'danger' : p === 'medium' ? 'warn' : 'neutral') as 'danger' | 'warn' | 'neutral'

type Mode = { kind: 'view' | 'refuse' | 'edit' | 'validate'; p: Proposal } | null

export default function ValidationPage() {
  const { user } = useAuth()
  const toast = useToast()
  const [, force] = useState(0)
  useEffect(() => { const f = () => force((n) => n + 1); window.addEventListener('carbulis:proposals', f); return () => window.removeEventListener('carbulis:proposals', f) }, [])
  const [filter, setFilter] = useState<ProposalStatus | 'all'>('pending')
  const [mode, setMode] = useState<Mode>(null)
  const [note, setNote] = useState('')
  const [desc, setDesc] = useState('')
  const [saving, setSaving] = useState('')

  const all = loadProposals(), decisions = loadDecisions()
  const list = all.filter((p) => filter === 'all' || p.status === filter)
  const by = user?.name ?? 'Inconnu'
  const open = (kind: NonNullable<Mode>['kind'], p: Proposal) => { setMode({ kind, p }); setNote(''); setDesc(p.description); setSaving(p.savingMonthly == null ? '' : String(p.savingMonthly)) }
  const close = () => setMode(null)
  const count = (s: ProposalStatus) => all.filter((p) => p.status === s).length

  function confirm() {
    if (!mode) return
    const { kind, p } = mode
    if (kind === 'validate') { decide(p.id, 'validated', by, note || undefined); toast('Proposition validée et consignée. Aucun envoi automatique au client : la transmission reste une action manuelle.') }
    if (kind === 'refuse') { decide(p.id, 'refused', by, note || undefined); toast('Proposition refusée et consignée dans l’historique.', 'info') }
    if (kind === 'edit') {
      const s = saving === '' ? null : Number(saving)
      decide(p.id, 'modified', by, note || undefined, { description: desc, savingMonthly: s })
      toast('Proposition modifiée. Elle reste à transmettre manuellement après vérification.', 'info')
    }
    close()
  }

  return (
    <div className="mx-auto max-w-6xl space-y-4">
      <PageTitle title="Validation humaine" sub="Chaque proposition des agents doit être examinée ici. Rien n'est envoyé à un client sans décision d'un chargé de clientèle." />
      <Notice tone="info" title="Règle de contrôle"><span className="flex items-center gap-2"><ShieldCheck className="size-4 shrink-0" aria-hidden />Aucune action externe n'est exécutée par cette application. Une validation consigne la décision ; l'envoi au client reste une étape manuelle (backend requis pour l'automatiser sous contrôle).</span></Notice>

      <div role="tablist" aria-label="Filtrer par statut" className="flex flex-wrap gap-2">
        {([['pending', 'En attente'], ['validated', 'Validées'], ['refused', 'Refusées'], ['modified', 'Modifiées'], ['all', 'Toutes']] as const).map(([k, l]) => (
          <button key={k} role="tab" aria-selected={filter === k} onClick={() => setFilter(k)} className={`min-h-12 rounded-full border-2 px-5 text-base font-bold ${filter === k ? 'border-brand bg-brand text-on-brand' : 'border-edge bg-transparent'}`}>{l}{k !== 'all' && <span className="num ml-1">({count(k)})</span>}</button>))}
      </div>

      <ul className="space-y-3">
        {list.length === 0 && <li className="text-sm text-muted">Aucune proposition dans cette catégorie.</li>}
        {list.map((p) => (
          <li key={p.id} className="rounded-xl border border-line bg-card p-4">
            <div className="flex flex-wrap items-center gap-2">
              <Badge tone="dark">{p.type}</Badge><Badge tone={tone(p.status)}>{STATUS_LABEL[p.status]}</Badge><Badge tone={ptone(p.priority)}>Priorité {PRIORITY_LABEL[p.priority].toLowerCase()}</Badge>
              {p.origin === 'demo' ? <SourceTag kind="demo" /> : <Badge tone="info">Proposée par l'agent</Badge>}
            </div>
            <h2 className="mt-2 text-base font-extrabold">{clientName(p.clientId)}</h2>
            <p className="text-sm">{p.description}</p>
            <p className="mt-1 text-xs text-muted">{fmtDateTime(p.createdAt)} · {p.savingMonthly != null ? <>Économie potentielle : <b className="text-gain">{fmtEur(p.savingMonthly)}/mois</b> (théorique)</> : 'Pas d’économie chiffrée'}</p>
            <div className="mt-3 flex flex-wrap gap-2">
              <Button variant="secondary" onClick={() => open('view', p)}><Eye className="size-4" aria-hidden />Consulter</Button>
              {p.status === 'pending' || p.status === 'modified' ? <>
                <Button onClick={() => open('validate', p)}><Check className="size-4" aria-hidden />Valider</Button>
                <Button variant="secondary" onClick={() => open('edit', p)}><Pencil className="size-4" aria-hidden />Modifier</Button>
                <Button variant="danger" onClick={() => open('refuse', p)}><X className="size-4" aria-hidden />Refuser</Button></> : null}
            </div>
          </li>))}
      </ul>

      <Panel title="Historique des décisions">
        {decisions.length === 0 ? <p className="text-sm text-muted">Aucune décision enregistrée pour le moment.</p> : (
          <ol className="space-y-2 text-sm">{decisions.slice(0, 50).map((d) => (
            <li key={d.id} className="border-b border-line/60 pb-2"><span className="num font-bold">{fmtDateTime(d.at)}</span> — <b>{d.action === 'created' ? 'Création' : STATUS_LABEL[d.action]}</b> · {d.proposalId} · {d.by}
              {d.note && <p className="text-muted">Motif : {d.note}</p>}{d.changes && <p className="text-muted">Modifications : {d.changes}</p>}</li>))}</ol>)}
      </Panel>

      <Modal open={!!mode} onClose={close}
        title={mode ? { view: 'Consulter la proposition', validate: 'Valider la proposition', refuse: 'Refuser la proposition', edit: 'Modifier la proposition' }[mode.kind] : ''}
        footer={mode && mode.kind !== 'view' ? <><Button variant="secondary" onClick={close}>Annuler</Button><Button variant={mode.kind === 'refuse' ? 'danger' : 'primary'} onClick={confirm} disabled={mode.kind === 'refuse' && !note.trim()}>{{ validate: 'Confirmer la validation', refuse: 'Confirmer le refus', edit: 'Enregistrer la modification', view: '' }[mode.kind]}</Button></> : <Button variant="secondary" onClick={close}>Fermer</Button>}>
        {mode && (
          <div className="space-y-3 text-sm">
            <dl className="grid grid-cols-[8rem_1fr] gap-x-3 gap-y-1">
              <dt className="font-bold">Type</dt><dd>{mode.p.type}</dd>
              <dt className="font-bold">Client</dt><dd>{clientName(mode.p.clientId)}</dd>
              <dt className="font-bold">Date</dt><dd>{fmtDateTime(mode.p.createdAt)}</dd>
              <dt className="font-bold">Priorité</dt><dd>{PRIORITY_LABEL[mode.p.priority]}</dd>
              <dt className="font-bold">Justification</dt><dd>{mode.p.justification}</dd>
              <dt className="font-bold">Données utilisées</dt><dd><ul className="list-disc pl-4">{mode.p.dataUsed.map((d) => <li key={d}>{d}</li>)}</ul></dd>
            </dl>
            {mode.kind === 'edit' ? <>
              <Field label="Description">{(id) => <textarea id={id} className="min-h-24 w-full rounded-lg border border-line p-2" value={desc} onChange={(e) => setDesc(e.target.value)} />}</Field>
              <Field label="Économie potentielle mensuelle (€, vide = non chiffrée)">{(id) => <Input id={id} type="number" min={0} value={saving} onChange={(e) => setSaving(e.target.value)} />}</Field></>
              : <p><b>Description :</b> {mode.p.description}</p>}
            {mode.kind !== 'view' && <Field label={mode.kind === 'refuse' ? 'Motif du refus (obligatoire)' : 'Commentaire (facultatif)'}>{(id) => <textarea id={id} className="min-h-20 w-full rounded-lg border border-line p-2" value={note} onChange={(e) => setNote(e.target.value)} />}</Field>}
            {mode.kind === 'validate' && <Notice tone="warn">En validant, vous attestez avoir relu cette proposition. Rien n'est envoyé automatiquement.</Notice>}
          </div>)}
      </Modal>
    </div>
  )
}
