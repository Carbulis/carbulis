import { useEffect, useState } from 'react'
import { Printer } from 'lucide-react'
import { loadReports } from '../validation/reports'
import ReportView from '../validation/ReportView'
import { Button, Notice, PageTitle, Panel } from '../../components/ui/ui'
import { useAuth } from '../auth/AuthContext'
import { DEMO_CLIENTS } from '../../data/demo/clients'

export default function Report() {
  const { user } = useAuth()
  const [, force] = useState(0)
  useEffect(() => { const f = () => force((n) => n + 1); window.addEventListener('carbulis:reports', f); return () => window.removeEventListener('carbulis:reports', f) }, [])
  const mine = DEMO_CLIENTS[0] // en démonstration, la société du gestionnaire est le client c1 — le backend fournira le lien utilisateur → client
  const list = loadReports().filter((r) => r.clientId === mine.id && r.status === 'validated').sort((a, b) => b.createdAt.localeCompare(a.createdAt))
  const [sel, setSel] = useState(0)
  const r = list[sel]
  return (
    <div className="mx-auto max-w-4xl space-y-4">
      <PageTitle title="Rapport hebdomadaire" sub={`${user?.company} — rapports validés par votre chargé de clientèle Carbulis.`} actions={r && <Button variant="secondary" onClick={() => window.print()} className="no-print"><Printer className="size-4" aria-hidden />Imprimer / PDF</Button>} />
      <Notice>Seuls les rapports relus et validés par un chargé de clientèle Carbulis sont affichés ici. Les brouillons ne sont jamais transmis automatiquement.</Notice>
      {list.length > 1 && <div className="no-print flex flex-wrap gap-2" role="group" aria-label="Choisir la semaine">{list.map((x, i) => <Button key={x.id} variant={i === sel ? 'primary' : 'secondary'} onClick={() => setSel(i)}>{x.week}</Button>)}</div>}
      <Panel>{r ? <ReportView r={r} /> : <p className="text-sm text-muted">Aucun rapport validé pour le moment.</p>}</Panel>
    </div>
  )
}
