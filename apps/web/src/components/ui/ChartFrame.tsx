import type { ReactNode } from 'react'
import { Panel, type SourceKind } from './ui'

/** Cadre de graphique : titre, « comment lire », résumé textuel, tableau de valeurs, source. */
export function ChartFrame({ title, source, howTo, summary, table, children, footnote }: {
  title: string; source: SourceKind; howTo: string; summary: ReactNode
  table: { headers: string[]; rows: (string | number)[][] }
  children: ReactNode; footnote?: ReactNode
}) {
  return (
    <Panel title={title} source={source}>
      <p className="mb-1 text-sm text-muted">{howTo}</p>
      <p className="mb-3 text-sm font-bold" aria-live="polite">{summary}</p>
      <div className="h-64 md:h-80" role="img" aria-label={`${title}. ${typeof summary === 'string' ? summary : ''} Les valeurs détaillées sont dans le tableau ci-dessous.`}>{children}</div>
      {footnote && <p className="mt-2 text-xs text-muted">{footnote}</p>}
      <details className="mt-3">
        <summary className="min-h-12 cursor-pointer py-2 text-sm font-bold text-brand">Voir les valeurs ({table.rows.length})</summary>
        <div className="max-h-72 overflow-auto">
          <table className="w-full text-sm"><caption className="sr-only">{title}</caption>
            <thead><tr className="text-left text-xs uppercase text-muted">{table.headers.map((h) => <th key={h} scope="col" className="py-1 pr-3">{h}</th>)}</tr></thead>
            <tbody>{table.rows.map((r, i) => <tr key={i} className="border-t border-line/60">{r.map((c, j) => <td key={j} className="num py-1 pr-3">{c}</td>)}</tr>)}</tbody></table>
        </div>
      </details>
    </Panel>
  )
}
export const AXIS = { fontSize: 12, fill: '#a9b5af' }

export const TOOLTIP = { contentStyle: { background: '#1d2521', border: '1px solid #3a4742', borderRadius: 12, color: '#f4f7f5' }, itemStyle: { color: '#f4f7f5' }, labelStyle: { color: '#a9b5af' } }
