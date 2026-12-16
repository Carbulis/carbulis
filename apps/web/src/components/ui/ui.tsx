import { useEffect, useId, useRef, type ButtonHTMLAttributes, type ReactNode, type InputHTMLAttributes, type SelectHTMLAttributes } from 'react'
import { AlertTriangle, CircleAlert, Info, X } from 'lucide-react'

type BtnVariant = 'primary' | 'secondary' | 'danger' | 'ghost'
export function Button({ variant = 'primary', size = 'md', className = '', ...p }: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: BtnVariant; size?: 'md' | 'lg' }) {
  const v = {
    primary: 'bg-brand text-on-brand hover:bg-brand-700 border-brand',
    secondary: 'bg-transparent text-ink border-ink hover:bg-card',
    danger: 'bg-danger text-on-brand border-danger hover:opacity-90',
    ghost: 'bg-transparent border-transparent text-ink hover:bg-card',
  }[variant]
  const s = size === 'lg' ? 'min-h-14 px-5 text-base' : 'min-h-12 px-5 text-base'
  return <button {...p} className={`inline-flex items-center justify-center gap-2 rounded-full border-2 font-extrabold transition-colors disabled:opacity-50 disabled:cursor-not-allowed ${v} ${s} ${className}`} />
}

export function Field({ label, hint, children, className = '' }: { label: string; hint?: string; children: (id: string) => ReactNode; className?: string }) {
  const id = useId()
  return (
    <div className={className}>
      <label htmlFor={id} className="mb-1 block text-sm font-bold">{label}</label>
      {children(id)}
      {hint && <p className="mt-1 text-xs text-muted">{hint}</p>}
    </div>
  )
}
const inputCls = 'w-full min-h-12 rounded-xl border-2 border-edge bg-card px-3 text-base md:text-sm text-ink placeholder:text-muted'
export const Input = (p: InputHTMLAttributes<HTMLInputElement>) => <input {...p} className={`${inputCls} ${p.className ?? ''}`} />
export const Select = (p: SelectHTMLAttributes<HTMLSelectElement>) => <select {...p} className={`${inputCls} ${p.className ?? ''}`} />

type BadgeTone = 'neutral' | 'gain' | 'warn' | 'danger' | 'info' | 'dark'
export function Badge({ tone = 'neutral', icon, children }: { tone?: BadgeTone; icon?: ReactNode; children: ReactNode }) {
  const t = { neutral: 'bg-surface text-ink', gain: 'bg-gain-bg text-gain', warn: 'bg-warn-bg text-warn', danger: 'bg-danger-bg text-danger', info: 'bg-info-bg text-ink', dark: 'bg-petrol text-ink' }[tone]
  return <span className={`inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-xs font-bold ${t}`}>{icon}{children}</span>
}

/** Marque l'origine de chaque donnée : jamais de confusion officiel / calculé / prévu / démo */
export type SourceKind = 'official' | 'computed' | 'forecast' | 'demo'
export function SourceTag({ kind }: { kind: SourceKind }) {
  const m = {
    official: ['Source officielle', 'bg-gain-bg text-gain'],
    computed: ['Calcul Carbulis', 'bg-info-bg text-ink'],
    forecast: ['Prévision (non officielle)', 'bg-warn-bg text-warn'],
    demo: ['Données de démonstration', 'bg-surface text-ink border border-dashed border-muted'],
  }[kind]
  return <span className={`inline-flex rounded px-1.5 py-0.5 text-[11px] font-bold uppercase tracking-wide ${m[1]}`}>{m[0]}</span>
}

export function Notice({ tone = 'info', title, children, action }: { tone?: 'info' | 'warn' | 'danger' | 'gain'; title?: string; children?: ReactNode; action?: ReactNode }) {
  const t = { info: ['bg-info-bg border-petrol/30', Info], warn: ['bg-warn-bg border-warn/40', AlertTriangle], danger: ['bg-danger-bg border-danger/40', CircleAlert], gain: ['bg-gain-bg border-gain/40', Info] }[tone] as [string, typeof Info]
  const I = t[1]
  return (
    <div role={tone === 'danger' ? 'alert' : 'note'} className={`flex gap-3 rounded-xl border p-3 text-sm ${t[0]}`}>
      <I className="mt-0.5 size-5 shrink-0" aria-hidden />
      <div className="flex-1">{title && <p className="font-bold">{title}</p>}{children && <div className={title ? 'mt-0.5' : ''}>{children}</div>}</div>
      {action}
    </div>
  )
}

export function Panel({ title, source, actions, children, className = '' }: { title?: string; source?: SourceKind; actions?: ReactNode; children: ReactNode; className?: string }) {
  return (
    <section className={`rounded-2xl border border-line bg-surface ${className}`}>
      {(title || actions) && (
        <header className="flex flex-wrap items-center justify-between gap-2 border-b border-line px-4 py-3">
          <div className="flex flex-wrap items-center gap-2">{title && <h2 className="text-base font-extrabold">{title}</h2>}{source && <SourceTag kind={source} />}</div>
          {actions}
        </header>
      )}
      <div className="p-4">{children}</div>
    </section>
  )
}

export function Stat({ label, value, sub, tone = 'neutral', source }: { label: string; value: ReactNode; sub?: ReactNode; tone?: 'neutral' | 'gain' | 'warn' | 'danger'; source?: SourceKind }) {
  const c = { neutral: 'text-ink', gain: 'text-gain', warn: 'text-warn', danger: 'text-danger' }[tone]
  return (
    <div className="border-l-4 border-line pl-3" style={{ borderColor: tone === 'neutral' ? undefined : 'currentColor' }}>
      <p className="text-xs font-bold uppercase tracking-wide text-muted">{label}</p>
      <p className={`num text-2xl font-extrabold ${c}`}>{value}</p>
      {sub && <p className="text-xs text-muted">{sub}</p>}
      {source && <div className="mt-1"><SourceTag kind={source} /></div>}
    </div>
  )
}

export function Modal({ open, onClose, title, children, footer }: { open: boolean; onClose: () => void; title: string; children: ReactNode; footer?: ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null)
  const id = useId()
  useEffect(() => {
    const d = ref.current
    if (!d) return
    if (open && !d.open) d.showModal()
    if (!open && d.open) d.close()
  }, [open])
  return (
    <dialog ref={ref} onClose={onClose} onClick={(e) => { if (e.target === ref.current) onClose() }} aria-labelledby={id}
      className="m-auto w-[min(40rem,calc(100vw-1.5rem))] max-h-[90vh] rounded-xl border border-line bg-card p-0 text-ink backdrop:bg-black/50">
      <div className="flex items-center justify-between border-b border-line px-4 py-3">
        <h2 id={id} className="text-lg font-extrabold">{title}</h2>
        <button className="rounded p-2 hover:bg-surface" onClick={onClose} aria-label="Fermer la fenêtre"><X className="size-5" /></button>
      </div>
      <div className="max-h-[65vh] overflow-y-auto p-4">{children}</div>
      {footer && <div className="flex flex-wrap justify-end gap-2 border-t border-line px-4 py-3">{footer}</div>}
    </dialog>
  )
}

export function PageTitle({ title, sub, actions }: { title: string; sub?: string; actions?: ReactNode }) {
  return (
    <div className="mb-4 flex flex-wrap items-end justify-between gap-3">
      <div><h1 className="text-2xl font-extrabold">{title}</h1>{sub && <p className="mt-0.5 max-w-3xl text-sm text-muted">{sub}</p>}</div>
      {actions}
    </div>
  )
}

/** Tableau sur desktop, liste de cartes sur mobile */
export function ResponsiveTable<T>({ rows, columns, rowKey, caption }: {
  rows: T[]; rowKey: (r: T) => string; caption: string
  columns: { header: string; cell: (r: T) => ReactNode; primary?: boolean; align?: 'right' }[]
}) {
  return (
    <>
      <table className="hidden w-full text-sm md:table">
        <caption className="sr-only">{caption}</caption>
        <thead><tr className="border-b border-line text-left text-xs uppercase tracking-wide text-muted">
          {columns.map((c) => <th key={c.header} scope="col" className={`py-2 pr-3 font-bold ${c.align === 'right' ? 'text-right' : ''}`}>{c.header}</th>)}
        </tr></thead>
        <tbody>{rows.map((r) => (
          <tr key={rowKey(r)} className="border-b border-line/60 last:border-0">
            {columns.map((c) => <td key={c.header} className={`num py-2 pr-3 ${c.primary ? 'font-bold' : ''} ${c.align === 'right' ? 'text-right' : ''}`}>{c.cell(r)}</td>)}
          </tr>))}
        </tbody>
      </table>
      <ul className="space-y-2 md:hidden" aria-label={caption}>
        {rows.map((r) => (
          <li key={rowKey(r)} className="rounded-xl border border-line p-3 text-sm">
            {columns.map((c) => c.primary
              ? <p key={c.header} className="mb-1 text-base font-extrabold">{c.cell(r)}</p>
              : <div key={c.header} className="flex justify-between gap-3 py-0.5"><span className="text-muted">{c.header}</span><span className="num text-right font-semibold">{c.cell(r)}</span></div>)}
          </li>))}
      </ul>
    </>
  )
}
