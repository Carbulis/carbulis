import { Suspense, useEffect, useRef, useState, type ReactNode } from 'react'
import { NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom'
import { Bell, CalendarClock, ChartLine, ClipboardCheck, FileText, LayoutDashboard, LogOut, MapPin, Menu, MessagesSquare, RefreshCw, Calculator, X, TriangleAlert, Database } from 'lucide-react'
import { LogoMark } from '../components/ui/LogoMark'
import { useAuth } from '../features/auth/AuthContext'
import { Ellipsis } from 'lucide-react'
import { ROLE_LABEL, type Role } from '../types/app'
import { useStations } from '../hooks/useStations'
import { fmtTime } from '../utils/format'
import { loadProposals } from '../features/validation/store'

interface Item { to: string; label: string; icon: ReactNode; end?: boolean; short?: string }
/** La barre du bas montre au plus 5 places : au-delà, la dernière ouvre le menu complet. */
const BAR_SLOTS = 5
const ic = 'size-5'
const NAV: Record<Role, Item[]> = {
  driver: [
    { to: '/conducteur', label: 'Stations', icon: <MapPin className={ic} />, end: true },
    { to: '/conducteur/previsions', label: 'Prévision', icon: <CalendarClock className={ic} /> },
  ],
  manager: [
    { to: '/flotte', label: 'Tableau de bord', short: 'Tableau', icon: <LayoutDashboard className={ic} />, end: true },
    { to: '/carte', label: 'Carte', icon: <MapPin className={ic} /> },
    { to: '/flotte/historique', label: 'Historique', icon: <ChartLine className={ic} /> },
    { to: '/flotte/previsions', label: 'Prévisions', icon: <CalendarClock className={ic} /> },
    { to: '/flotte/simulateur', label: 'Simulateur', icon: <Calculator className={ic} /> },
    { to: '/flotte/rapport', label: 'Rapport', icon: <FileText className={ic} /> },
  ],
  supervisor: [
    { to: '/clientele', label: 'Validations', icon: <ClipboardCheck className={ic} />, end: true },
    { to: '/clientele/agent', label: 'Agent superviseur', short: 'Agent', icon: <MessagesSquare className={ic} /> },
    { to: '/clientele/rapports', label: 'Rapports clients', short: 'Rapports', icon: <FileText className={ic} /> },
    { to: '/clientele/sources', label: 'Sources de données', short: 'Sources', icon: <Database className={ic} /> },
  ],
}

export function Logo() {
  return (
    <div className="flex items-center gap-2">
      <LogoMark className="size-9" />
      <span className="text-xl font-extrabold uppercase tracking-wide text-ink">Carbulis</span>
    </div>
  )
}

export function DataStatus({ compact = false }: { compact?: boolean }) {
  const { snapshot, loading, error, refresh } = useStations()
  return (
    <div className={`flex items-center gap-2 ${compact ? 'text-xs' : 'text-sm'}`}>
      {error && <span className="flex items-center gap-1 font-bold text-danger"><TriangleAlert className="size-4" aria-hidden />{snapshot ? 'Actualisation échouée' : 'Source indisponible'}</span>}
      {snapshot && <span className="text-muted">Récupéré à <b className="num text-ink">{fmtTime(snapshot.fetchedAt)}</b></span>}
      <button onClick={() => void refresh()} disabled={loading} className="inline-flex min-h-12 items-center gap-1 rounded-lg border border-line bg-card px-2.5 font-bold hover:bg-surface disabled:opacity-60" aria-label="Actualiser les prix officiels maintenant">
        <RefreshCw className={`size-4 ${loading ? 'animate-spin' : ''}`} aria-hidden />{!compact && 'Actualiser'}
      </button>
    </div>
  )
}

export default function AppShell() {
  const { user, logout } = useAuth()
  const nav = useNavigate()
  const loc = useLocation()
  const [open, setOpen] = useState(false)
  const panelRef = useRef<HTMLDivElement>(null)
  const [pending, setPending] = useState(0)
  useEffect(() => { setOpen(false) }, [loc.pathname])
  useEffect(() => {
    const f = () => setPending(loadProposals().filter((p) => p.status === 'pending').length)
    f(); window.addEventListener('carbulis:proposals', f); return () => window.removeEventListener('carbulis:proposals', f)
  }, [])
  // Menu mobile : le focus y reste, Échap le ferme, et le focus revient au bouton qui l'a ouvert.
  useEffect(() => {
    if (!open) return
    const opener = document.activeElement as HTMLElement | null
    const focusables = () => [...(panelRef.current?.querySelectorAll<HTMLElement>('a[href], button:not([disabled])') ?? [])]
    focusables()[0]?.focus()
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') { setOpen(false); return }
      if (e.key !== 'Tab') return
      const f = focusables()
      if (!f.length) return
      const first = f[0], last = f[f.length - 1]
      if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus() }
      else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus() }
    }
    document.addEventListener('keydown', onKey)
    return () => { document.removeEventListener('keydown', onKey); opener?.focus() }
  }, [open])
  if (!user) return null
  const items = NAV[user.role]
  const linkCls = ({ isActive }: { isActive: boolean }) =>
    `flex min-h-12 items-center gap-3 rounded-lg px-3 text-sm font-bold ${isActive ? 'bg-card text-brand ring-2 ring-inset ring-brand/60' : 'text-ink/90 hover:bg-card/10'}`
  const doLogout = async () => { await logout(); nav('/connexion') }

  return (
    <div className="min-h-dvh md:grid md:grid-cols-[15rem_1fr]">
      <a href="#contenu" className="sr-only-focusable fixed left-2 top-2 z-[5000] rounded bg-card px-3 py-2 font-bold">Aller au contenu</a>
      {/* Sidebar desktop */}
      <aside data-dark className="sticky top-0 hidden h-dvh flex-col border-r border-line bg-surface p-3 md:flex" aria-label="Navigation principale">
        <div className="px-2 py-3"><Logo /></div>
        <nav className="mt-3 flex flex-1 flex-col gap-1">
          {items.map((i) => <NavLink key={i.to} to={i.to} end={i.end} className={linkCls}>{i.icon}{i.label}</NavLink>)}
        </nav>
        <div className="rounded-xl bg-card p-3 text-sm text-muted">
          <p className="font-bold text-ink">{user.name}</p>
          <p>{ROLE_LABEL[user.role]}</p>
          <p className="mt-1 opacity-80">{user.company}</p>
        </div>
      </aside>

      <div className="flex min-w-0 flex-col">
        <header className="sticky top-0 z-[1100] flex items-center gap-2 border-b border-line bg-paper/95 px-3 py-2 backdrop-blur md:px-6">
          <button className="grid size-12 place-items-center rounded-lg border border-line bg-card md:hidden" aria-label="Ouvrir le menu" aria-expanded={open} aria-controls="menu-mobile" onClick={() => setOpen(true)}><Menu className="size-5" /></button>
          <div className="md:hidden"><Logo /></div>
          <div className="ml-auto flex items-center gap-2">
            <span className="hidden items-center gap-2 rounded-full border border-edge px-3 py-1.5 text-sm font-bold lg:inline-flex"><span className="size-2 rounded-full bg-warn" aria-hidden />Prototype en construction</span>
            <DataStatus compact />
            {user.role === 'supervisor' && (
              <button onClick={() => nav('/clientele')} className="relative grid size-12 place-items-center rounded-lg border border-line bg-card" aria-label={`Notifications : ${pending} proposition(s) en attente de validation`}>
                <Bell className="size-5" />{pending > 0 && <span className="absolute -right-1 -top-1 grid min-w-5 place-items-center rounded-full bg-danger px-1 text-[11px] font-extrabold text-on-brand">{pending}</span>}
              </button>
            )}
            <button onClick={doLogout} className="inline-flex min-h-12 items-center gap-2 rounded-lg border border-line bg-card px-3 text-sm font-bold hover:bg-surface"><LogOut className="size-4" aria-hidden /><span className="hidden sm:inline">Déconnexion</span><span className="sr-only sm:hidden">Déconnexion</span></button>
          </div>
        </header>

        <main id="contenu" className="flex-1 px-3 pb-24 pt-4 md:px-6 md:pb-8" tabIndex={-1}><Suspense fallback={<p className="text-base text-muted" role="status">Chargement…</p>}><Outlet /></Suspense></main>

        {/* Navigation mobile : barre basse (au plus 5 places, la dernière ouvre le menu complet quand il y a plus d'entrées) */}
        {items.length > 1 && (() => {
          const more = items.length > BAR_SLOTS
          const shown = more ? items.slice(0, BAR_SLOTS - 1) : items
          const cell = 'flex min-h-14 flex-col items-center justify-center gap-0.5 text-xs font-bold border-t-4'
          return (
            <nav aria-label="Navigation mobile" className="fixed inset-x-0 bottom-0 z-[1100] grid border-t border-line bg-surface md:hidden" style={{ gridTemplateColumns: `repeat(${shown.length + (more ? 1 : 0)}, 1fr)` }} data-dark>
              {shown.map((i) => (
                <NavLink key={i.to} to={i.to} end={i.end} className={({ isActive }) => `${cell} ${isActive ? 'border-brand bg-surface text-brand' : 'border-transparent text-ink'}`}>{i.icon}<span className="truncate">{i.short ?? i.label.split(' ')[0]}</span></NavLink>
              ))}
              {more && <button type="button" onClick={() => setOpen(true)} aria-expanded={open} aria-controls="menu-mobile" className={`${cell} border-transparent text-ink`}><Ellipsis className={ic} aria-hidden /><span>Plus</span></button>}
            </nav>
          )
        })()}
      </div>

      {/* Menu mobile complet */}
      {open && (
        <div id="menu-mobile" className="fixed inset-0 z-[4000] md:hidden" role="dialog" aria-modal="true" aria-label="Menu">
          <button className="absolute inset-0 bg-black/50" aria-label="Fermer le menu" onClick={() => setOpen(false)} />
          <div ref={panelRef} data-dark className="absolute inset-y-0 left-0 flex w-72 flex-col border-r border-line bg-surface p-3">
            <div className="flex items-center justify-between px-2 py-3"><Logo /><button className="grid size-12 place-items-center text-ink" onClick={() => setOpen(false)} aria-label="Fermer le menu"><X /></button></div>
            <nav className="flex flex-col gap-1">{items.map((i) => <NavLink key={i.to} to={i.to} end={i.end} className={linkCls}>{i.icon}{i.label}</NavLink>)}</nav>
            <div className="mt-auto rounded-xl bg-card p-3 text-sm text-muted"><p className="font-bold text-ink">{user.name}</p><p>{ROLE_LABEL[user.role]}</p></div>
          </div>
        </div>
      )}
    </div>
  )
}
