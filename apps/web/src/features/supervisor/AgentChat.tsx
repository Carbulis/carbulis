import { useEffect, useRef, useState, type FormEvent } from 'react'
import { Bot, ListPlus, MessageSquarePlus, Send, User as UserIcon } from 'lucide-react'
import { demoAgent, SUGGESTIONS, type AgentReply } from '../../services/agent/agentService'
import { liveAgent } from '../../services/agent/liveAgent'
import { apiEnabled } from '../../services/datacarbu/client'
import { useStations } from '../../hooks/useStations'
import { useLocalState } from '../../hooks/useLocalState'
import { addProposal } from '../validation/store'
import { useAuth } from '../auth/AuthContext'
import { useToast } from '../../components/ui/Toast'
import { Badge, Button, Notice, PageTitle, SourceTag } from '../../components/ui/ui'
import { fmtDateTime } from '../../utils/format'

interface Msg { id: string; role: 'user' | 'agent'; text?: string; reply?: AgentReply; at: string; proposalAdded?: boolean }
interface Conv { id: string; title: string; msgs: Msg[] }
const agent = apiEnabled ? liveAgent : demoAgent
const LIVE = agent.mode === 'live'
const newConv = (): Conv => ({ id: `cv-${Date.now()}`, title: 'Nouvelle conversation', msgs: [] })

export default function AgentChat() {
  const { snapshot } = useStations()
  const { user } = useAuth()
  const toast = useToast()
  const [convs, setConvs] = useLocalState<Conv[]>('carbulis.agent.convs.v1', [newConv()])
  const [activeId, setActiveId] = useState(convs[0].id)
  const [text, setText] = useState('')
  const [busy, setBusy] = useState(false)
  const endRef = useRef<HTMLDivElement>(null)
  const conv = convs.find((c) => c.id === activeId) ?? convs[0]
  useEffect(() => { endRef.current?.scrollIntoView({ block: 'end' }) }, [conv.msgs.length, busy])

  const patch = (id: string, fn: (c: Conv) => Conv) => setConvs((cs) => cs.map((c) => (c.id === id ? fn(c) : c)))

  async function ask(q: string) {
    if (!q.trim() || busy) return
    if (!LIVE && !snapshot) { toast('Les prix officiels ne sont pas chargés : l’agent ne peut pas répondre.', 'warn'); return }
    const cid = conv.id
    const um: Msg = { id: `m-${Date.now()}`, role: 'user', text: q, at: new Date().toISOString() }
    patch(cid, (c) => ({ ...c, title: c.msgs.length ? c.title : q.slice(0, 40), msgs: [...c.msgs, um] }))
    setText(''); setBusy(true)
    try {
      const reply = await agent.ask(q, { stations: snapshot?.stations ?? [], fetchedAt: snapshot?.fetchedAt ?? new Date() })
      patch(cid, (c) => ({ ...c, msgs: [...c.msgs, { id: `m-${Date.now()}a`, role: 'agent', reply, at: new Date().toISOString() }] }))
    } catch (e) {
      patch(cid, (c) => ({ ...c, msgs: [...c.msgs, { id: `m-${Date.now()}e`, role: 'agent', text: `Erreur : ${(e as Error).message}`, at: new Date().toISOString() }] }))
    } finally { setBusy(false) }
  }
  const submit = (e: FormEvent) => { e.preventDefault(); void ask(text) }
  const add = (m: Msg) => {
    if (!m.reply?.proposal) return
    addProposal(m.reply.proposal, user?.name ?? 'Agent')
    patch(conv.id, (c) => ({ ...c, msgs: c.msgs.map((x) => (x.id === m.id ? { ...x, proposalAdded: true } : x)) }))
    toast('Proposition ajoutée à la file « En attente ». Rien n’est envoyé au client.', 'info')
  }

  return (
    <div className="mx-auto max-w-6xl">
      <PageTitle title="Agent superviseur" sub="Posez vos questions sur les prix, les régions, les économies et les clients. Les réponses citent leurs sources." />
      <div className="mb-3">{LIVE
        ? <Notice tone="info" title="Assistant IA limité aux carburants">Il répond uniquement aux questions sur les prix, les stations, les prévisions, les flottes et les clients Carbulis. Les réponses viennent d'une IA : vérifiez-les avant toute décision.</Notice>
        : <Notice tone="warn" title="Mode démonstration — aucune IA connectée">Les réponses sont calculées par des règles à partir des prix officiels chargés et de données clients fictives. L'IA réelle s'active dès que l'API Carbulis est configurée.</Notice>}</div>
      <div className="grid grid-cols-1 gap-4 md:grid-cols-[14rem_1fr]">
        <aside aria-label="Historique des conversations" className="space-y-2">
          <Button variant="secondary" className="w-full" onClick={() => { const c = newConv(); setConvs((cs) => [c, ...cs]); setActiveId(c.id) }}><MessageSquarePlus className="size-4" aria-hidden />Nouvelle</Button>
          <ul className="max-h-40 space-y-1 overflow-y-auto md:max-h-[60vh]">{convs.map((c) => (
            <li key={c.id}><button onClick={() => setActiveId(c.id)} aria-current={c.id === conv.id} className={`min-h-12 w-full truncate rounded-lg px-3 text-left text-sm font-bold ${c.id === conv.id ? 'bg-brand text-on-brand' : 'bg-card border border-line'}`}>{c.title}</button></li>))}</ul>
        </aside>

        <section aria-label="Conversation" className="flex min-h-[28rem] min-w-0 flex-col rounded-xl border border-line bg-card">
          <div className="flex-1 space-y-4 overflow-y-auto p-4" aria-live="polite">
            {conv.msgs.length === 0 && <p className="text-sm text-muted">Choisissez une suggestion ou écrivez votre question.</p>}
            {conv.msgs.map((m) => m.role === 'user'
              ? <div key={m.id} className="flex justify-end gap-2"><p className="max-w-[85%] rounded-2xl bg-card border border-edge px-3 py-2 text-base text-ink"><span className="sr-only">Vous : </span>{m.text}</p><UserIcon className="mt-2 size-5 shrink-0 text-muted" aria-hidden /></div>
              : <div key={m.id} className="flex gap-2"><Bot className="mt-1 size-5 shrink-0 text-brand" aria-hidden />
                <div className="max-w-[92%] space-y-2 rounded-xl border border-line bg-paper p-3 text-sm">
                  <p className="sr-only">Réponse de l'agent :</p>
                  {m.text ? <p>{m.text}</p> : m.reply && (<>
                    <h3 className="text-base font-extrabold">{m.reply.title}</h3>
                    {m.reply.paragraphs.map((p, i) => <p key={i}>{p}</p>)}
                    {m.reply.indicators.length > 0 && <dl className="grid gap-2 sm:grid-cols-2">{m.reply.indicators.map((i) => <div key={i.label} className="rounded-lg bg-card p-2"><dt className="text-xs text-muted">{i.label}</dt><dd className={`num font-extrabold ${i.tone === 'gain' ? 'text-gain' : i.tone === 'warn' ? 'text-warn' : i.tone === 'danger' ? 'text-danger' : ''}`}>{i.value}</dd></div>)}</dl>}
                    {m.reply.recommendation && <p className="rounded-lg bg-gain-bg p-2"><b>Recommandation : </b>{m.reply.recommendation}</p>}
                    {m.reply.limits && <p className="text-xs text-muted"><b>Limites : </b>{m.reply.limits}</p>}
                    {m.reply.sources.length > 0 && <p className="flex flex-wrap items-center gap-1 text-xs"><b>Sources :</b>{m.reply.sources.map((s) => <span key={s.label} className="inline-flex items-center gap-1"><SourceTag kind={s.kind} />{s.label}</span>)}</p>}
                    {m.reply.proposal && (m.proposalAdded ? <Badge tone="info">Ajoutée à la file de validation</Badge> : <Button variant="secondary" onClick={() => add(m)}><ListPlus className="size-4" aria-hidden />Soumettre à la validation humaine</Button>)}
                  </>)}
                  <p className="text-[11px] text-muted">{fmtDateTime(m.at)} · {LIVE ? 'réponse IA' : 'mode démonstration'}</p>
                </div></div>)}
            {busy && <p className="text-sm text-muted" role="status">L'agent analyse les données…</p>}
            <div ref={endRef} />
          </div>
          <div className="border-t border-line p-3">
            <div className="-mx-1 mb-2 flex gap-2 overflow-x-auto px-1 pb-1" aria-label="Questions suggérées" role="group">
              {SUGGESTIONS.map((s) => <button key={s} onClick={() => void ask(s)} disabled={busy} className="min-h-12 shrink-0 rounded-full border-2 border-edge px-4 text-sm font-semibold hover:bg-card disabled:opacity-50">{s}</button>)}
            </div>
            <form onSubmit={submit} className="flex gap-2">
              <label htmlFor="q" className="sr-only">Votre question</label>
              <input id="q" value={text} onChange={(e) => setText(e.target.value)} placeholder="Posez votre question…" className="min-h-12 flex-1 rounded-lg border border-line px-3 text-base md:text-sm" />
              <Button type="submit" className="min-h-12" disabled={busy || !text.trim()} aria-label="Envoyer"><Send className="size-4" aria-hidden /></Button>
            </form>
          </div>
        </section>
      </div>
    </div>
  )
}
