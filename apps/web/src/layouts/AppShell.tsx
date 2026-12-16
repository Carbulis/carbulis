import { useEffect, useState, type ReactNode } from 'react'
import { NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom'
import { Bell, CalendarClock, ChartLine, ClipboardCheck, FileText, LayoutDashboard, LogOut, MapPin, Menu, MessagesSquare, RefreshCw, Calculator, X, TriangleAlert, Database } from 'lucide-react'
import { LogoMark } from '../components/ui/LogoMark'
import { useAuth } from '../features/auth/AuthContext'
import { ROLE_LABEL, type Role } from '../types/app'
import { useStations } from '../hooks/useStations'
import { fmtTime } from '../utils/format'
import { loadProposals } from '../features/validation/store'

interface Item { to: string; label: string; icon: ReactNode; end?: boolean }
const ic = 'size-5'
const NAV: Record<Role, Item[]> = {
  driver: [
    { to: '/conducteur', label: 'Stations', icon: <MapPin className={ic} />, end: true },
    { to: '/conducteur/previsions', label: 'Prévision', icon: <CalendarClock className={ic} /> },
  ],
  manager: [
    { to: '/flotte', label: 'Tableau de bord', icon: <LayoutDashboard className={ic} />, end: true },
    { to: '/carte', label: 'Carte', icon: <MapPin className={ic} /> },
    { to: '/flotte/historique', label: 'Historique', icon: <ChartLine className={ic} /> },
    { to: '/flotte/previsions', label: 'Prévisions', icon: <CalendarClock className={ic} /> },
    { to: '/flotte/simulateur', label: 'Simulateur', icon: <Calculator className={ic} /> },
    { to: '/flotte/rapport', label: 'Rapport', icon: <FileText className={ic} /> },
  ],
  supervisor: [
    { to: '/clientele', label: 'Validations', icon: <ClipboardCheck className={ic} />, end: true },
    { to: '/clientele/agent', label: 'Agent superviseur', icon: <MessagesSquare className={ic} /> },
    { to: '/clientele/rapports', label: 'Rapports clients', icon: <FileText className={ic} /> },
    { to: '/clientele/sources', label: 'Sources de données', icon: <Database className={ic} /> },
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
      <button onClick={() => void refresh()} disabled={loading} className="inline-flex min-h-9 items-center gap-1 rounded-lg border border-line bg-card px-2.5 font-bold hover:bg-surface disabled:opacity-60" aria-label="Actualiser les prix officiels maintenant">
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
  const [pending, setPending] = useState(0)
  useEffect(() => { setOpen(false) }, [loc.pathname])
  useEffect(() => {
    const f = () => setPending(loadProposals().filter((p) => p.status === 'pending').length)
    f(); window.addEventListener('carbulis:proposals', f); return () => window.removeEventListener('carbulis:proposals', f)
  }, [])
  if (!user) return null
  const items = NAV[user.role]
  const linkCls = ({ isActive }: { isActive: boolean }) =>
    `flex min-h-12 items-center gap-3 rounded-lg px-3 text-sm font-bold ${isActive ? 'bg-card text-brand' : 'text-ink/90 hover:bg-card/10'}`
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
          <button className="grid size-12 place-items-center rounded-lg border border-line bg-card md:hidden" aria-label="Ouvrir le menu" aria-expanded={open} onClick={() => setOpen(true)}><Menu className="size-5" /></button>
          <div className="md:hidden"><Logo /></div>
          <div className="ml-auto flex items-center gap-2">
            <span className="hidden items-center gap-2 rounded-full border border-edge px-3 py-1.5 text-sm font-bold lg:inline-flex"><span className="size-2 rounded-full bg-warn" aria-hidden />Prototype en construction</span>
            <DataStatus compact />
            {user.role === 'supervisor' && (
              <button onClick={() => nav('/clientele')} className="relative grid size-12 place-items-center rounded-lg border border-line bg-card" aria-label={`Notifications : ${pending} proposition(s) en attente de validation`}>
                <Bell className="size-5" />{pending > 0 && <span className="absolute -right-1 -top-1 grid min-w-5 place-items-center rounded-full bg-danger px-1 text-[11px] font-extrabold text-ink">{pending}</span>}
              </button>
            )}
            <button onClick={doLogout} className="inline-flex min-h-12 items-center gap-2 rounded-lg border border-line bg-card px-3 text-sm font-bold hover:bg-surface"><LogOut className="size-4" aria-hidden /><span className="hidden sm:inline">Déconnexion</span><span className="sr-only sm:hidden">Déconnexion</span></button>
          </div>
        </header>

        <main id="contenu" className="flex-1 px-3 pb-24 pt-4 md:px-6 md:pb-8" tabIndex={-1}><Outlet /></main>

        {/* Navigation mobile : barre basse */}
        {items.length > 1 && (
          <nav aria-label="Navigation mobile" className="fixed inset-x-0 bottom-0 z-[1100] grid border-t border-line bg-surface md:hidden" style={{ gridTemplateColumns: `repeat(${Math.min(items.length, 5)}, 1fr)` }} data-dark>
            {items.slice(0, 5).map((i) => (
              <NavLink key={i.to} to={i.to} end={i.end} className={({ isActive }) => `flex min-h-14 flex-col items-center justify-center gap-0.5 text-xs font-bold ${isActive ? 'border-t-4 border-brand bg-surface text-brand' : 'border-t-4 border-transparent text-ink'}`}>{i.icon}<span className="truncate">{i.label.split(' ')[0]}</span></NavLink>
            ))}
          </nav>
        )}
      </div>

      {/* Menu mobile complet */}
      {open && (
        <div className="fixed inset-0 z-[4000] md:hidden" role="dialog" aria-modal="true" aria-label="Menu">
          <button className="absolute inset-0 bg-black/50" aria-label="Fermer le menu" onClick={() => setOpen(false)} />
          <div data-dark className="absolute inset-y-0 left-0 flex w-72 flex-col border-r border-line bg-surface p-3">
            <div className="flex items-center justify-between px-2 py-3"><Logo /><button className="grid size-12 place-items-center text-ink" onClick={() => setOpen(false)} aria-label="Fermer le menu"><X /></button></div>
            <nav className="flex flex-col gap-1">{items.map((i) => <NavLink key={i.to} to={i.to} end={i.end} className={linkCls}>{i.icon}{i.label}</NavLink>)}</nav>
            <div className="mt-auto rounded-xl bg-card p-3 text-sm text-muted"><p className="font-bold text-ink">{user.name}</p><p>{ROLE_LABEL[user.role]}</p></div>
          </div>
        </div>
      )}
    </div>
  )
}
