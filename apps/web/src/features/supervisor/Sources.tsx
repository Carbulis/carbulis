import { CheckCircle2, XCircle } from 'lucide-react'
import { Badge, Notice, PageTitle, Panel, SourceTag } from '../../components/ui/ui'
import { useStations } from '../../hooks/useStations'
import { DS_DAILY, DS_INSTANT, ODS_BASE, lastRateLimit } from '../../services/api/ods'
import { fmtDateTime, fmtNum } from '../../utils/format'

export default function Sources() {
  const { snapshot, error } = useStations()
  const rows = [
    { kind: 'official' as const, name: 'Prix des carburants en France — Flux instantané v2', id: DS_INSTANT, use: 'Carte, comparateur, classements, ruptures, horaires, moyennes régionales. Actualisé toutes les 10 minutes.', live: true },
    { kind: 'official' as const, name: 'Prix des carburants en France — Flux quotidien', id: DS_DAILY, use: 'Historique indicatif (prix moyen par date de relevé) et base de la prévision. Un enregistrement par station et par carburant (pas de série chronologique complète).', live: true },
    { kind: 'official' as const, name: 'Géocodage — Géoplateforme IGN', id: 'data.geopf.fr/geocodage', use: "Recherche d'adresse (API publique, sans clé).", live: true },
    { kind: 'computed' as const, name: 'Calculs Carbulis', id: 'local', use: 'Classements, économies, moyennes, simulateur, détection d’anomalies.', live: true },
    { kind: 'forecast' as const, name: 'Prévision à 7 jours', id: 'local', use: 'Régression pondérée sur le flux quotidien. Non officielle.', live: true },
    { kind: 'demo' as const, name: 'Clients, flottes, consommations, propositions d’agents, comptes', id: 'src/data/demo', use: 'Données FICTIVES, à remplacer par l’API client Carbulis.', live: false },
  ]
  return (
    <div className="mx-auto max-w-5xl space-y-4">
      <PageTitle title="Sources de données" sub="Ce qui est officiel, ce qui est calculé, prévu ou fictif — et l'état de la connexion." />
      {error && <Notice tone="danger" title="Connexion à la source officielle en échec">{error}</Notice>}
      <Panel title="État de la connexion officielle" source="official">
        <dl className="grid gap-3 text-sm sm:grid-cols-4">
          <div><dt className="text-muted">Statut</dt><dd className="flex items-center gap-1 font-bold">{snapshot && !error ? <><CheckCircle2 className="size-4 text-gain" aria-hidden />Connectée</> : <><XCircle className="size-4 text-danger" aria-hidden />Indisponible</>}</dd></div>
          <div><dt className="text-muted">Récupéré par Carbulis le</dt><dd className="num font-bold">{fmtDateTime(snapshot?.fetchedAt)}</dd></div>
          <div><dt className="text-muted">Stations exploitables</dt><dd className="num font-bold">{snapshot ? `${fmtNum(snapshot.stations.length)} / ${fmtNum(snapshot.totalRecords)}` : '—'}</dd></div>
          <div><dt className="text-muted">Quota restant (jour)</dt><dd className="num font-bold">{lastRateLimit.remaining != null ? `${fmtNum(lastRateLimit.remaining)} / ${fmtNum(lastRateLimit.limit ?? 0)}` : '—'}</dd></div>
        </dl>
        <p className="mt-2 text-xs text-muted">Les stations sans coordonnées (ou hors métropole) ne figurent pas sur la carte : {snapshot ? fmtNum(snapshot.withoutLocation) : '—'} écartées.</p>
      </Panel>
      <Panel title="Catalogue">
        <ul className="divide-y divide-line">{rows.map((r) => (
          <li key={r.name} className="py-3"><div className="flex flex-wrap items-center gap-2"><SourceTag kind={r.kind} /><b>{r.name}</b></div><p className="mt-1 text-sm">{r.use}</p><p className="num mt-1 break-all text-xs text-muted">{r.kind === 'official' && r.id.startsWith('prix') ? `${ODS_BASE}/${r.id}/records` : r.id}</p></li>))}</ul>
      </Panel>
      <Panel title="Ce qui nécessite un backend"><ul className="list-disc space-y-1 pl-5 text-sm">
        <li>Authentification et autorisations réelles (SSO/OIDC, contrôle d'accès côté serveur).</li>
        <li>Historique long terme des prix : la source ne fournit pas d'archive ; il faut collecter et stocker des relevés réguliers.</li>
        <li>Données clients réelles (flottes, transactions de cartes) et envoi contrôlé des rapports après validation.</li>
        <li>Agent IA réel (clé API côté serveur uniquement) ; <Badge>mode démonstration</Badge> aujourd'hui.</li></ul></Panel>
    </div>
  )
}
