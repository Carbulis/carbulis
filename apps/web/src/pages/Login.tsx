import { useState, type FormEvent } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import { Check, Fuel, LogIn, ShieldAlert, Smartphone, Gauge, Headset } from 'lucide-react'
import { useAuth } from '../features/auth/AuthContext'
import { DEMO_ACCOUNTS } from '../services/auth/authService'
import { ROLE_HOME, ROLE_LABEL } from '../types/app'
import { Button, Field, Input, Notice } from '../components/ui/ui'

export default function Login() {
  const { login } = useAuth()
  const nav = useNavigate()
  const loc = useLocation() as { state?: { from?: string } }
  const [email, setEmail] = useState('')
  const [pw, setPw] = useState('')
  const [err, setErr] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  async function submit(e: FormEvent) {
    e.preventDefault(); setErr(null); setBusy(true)
    try {
      const u = await login(email, pw)
      nav(loc.state?.from && loc.state.from.startsWith(ROLE_HOME[u.role]) ? loc.state.from : ROLE_HOME[u.role], { replace: true })
    } catch (x) { setErr((x as Error).message) } finally { setBusy(false) }
  }
  const icons = { driver: Smartphone, manager: Gauge, supervisor: Headset }

  return (
    <div className="grid min-h-dvh lg:grid-cols-[1fr_30rem]">
      <section data-dark className="flex flex-col justify-between border-r border-line bg-paper p-6 lg:p-12">
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-2"><Fuel className="size-8 text-brand" aria-hidden /><span className="text-xl font-extrabold uppercase tracking-wide">Carbulis</span></div>
          <span className="inline-flex items-center gap-2 rounded-full border border-edge px-3 py-1.5 text-sm font-bold"><span className="size-2 rounded-full bg-warn" aria-hidden />Prototype en construction</span>
        </div>
        <div className="my-10 max-w-xl">
          <p className="text-sm font-extrabold uppercase tracking-widest text-brand">Pour les gestionnaires de flottes</p>
          <h1 className="mt-3 text-4xl font-extrabold leading-tight lg:text-5xl">Le bon plein, à la bonne station, pour chaque véhicule.</h1>
          <p className="mt-4 text-lg text-muted">Carbulis s'appuie sur les prix publics des carburants en France pour indiquer à chaque conducteur la station la plus intéressante, et prévenir le gestionnaire quand les dépenses dérivent.</p>
          <ul className="mt-5 space-y-2 text-base">
            <li className="flex items-center gap-2"><Check className="size-5 text-brand" aria-hidden />Prix officiels, mis à jour en continu</li>
            <li className="flex items-center gap-2"><Check className="size-5 text-brand" aria-hidden />Date du relevé sous chaque prix</li>
            <li className="flex items-center gap-2"><Check className="size-5 text-brand" aria-hidden />Stations fermées ou en rupture jamais proposées</li>
          </ul>
        </div>
        <p className="text-sm text-muted">Données : data.economie.gouv.fr — Prix des carburants en France (licence ouverte). Fond de carte © OpenStreetMap.</p>
      </section>

      <section className="flex flex-col justify-center gap-5 p-6">
        <form onSubmit={submit} className="space-y-4" noValidate>
          <h2 className="text-3xl font-extrabold">Connexion</h2>
          <Field label="Adresse e-mail">{(id) => <Input id={id} type="email" autoComplete="username" required value={email} onChange={(e) => setEmail(e.target.value)} aria-describedby={err ? 'login-err' : undefined} />}</Field>
          <Field label="Mot de passe">{(id) => <Input id={id} type="password" autoComplete="current-password" required value={pw} onChange={(e) => setPw(e.target.value)} />}</Field>
          {err && <p id="login-err" role="alert" className="text-sm font-bold text-danger">{err}</p>}
          <Button type="submit" size="lg" className="w-full" disabled={busy}><LogIn className="size-5" aria-hidden />{busy ? 'Connexion…' : 'Se connecter'}</Button>
        </form>

        <Notice tone="warn" title="Mode démonstration — accès non sécurisé">
          Ces comptes sont publics et la session est conservée dans votre navigateur : ce n'est pas un contrôle d'accès réel. La version finale s'appuiera sur un backend d'authentification.
        </Notice>
        <div>
          <p className="mb-2 flex items-center gap-2 text-sm font-bold"><ShieldAlert className="size-4" aria-hidden />Comptes de démonstration</p>
          <ul className="space-y-2">
            {DEMO_ACCOUNTS.map((a) => { const I = icons[a.role]; return (
              <li key={a.id}>
                <button type="button" onClick={() => { setEmail(a.email); setPw(a.password); setErr(null) }} className="flex min-h-14 w-full items-center gap-3 rounded-lg border border-line bg-card px-3 text-left hover:bg-surface">
                  <I className="size-5 shrink-0 text-brand" aria-hidden />
                  <span className="flex-1"><span className="block text-sm font-bold">{ROLE_LABEL[a.role]}</span><span className="block text-xs text-muted">{a.email}</span></span>
                  <span className="text-xs font-bold text-brand">Remplir</span>
                </button>
              </li>) })}
          </ul>
        </div>
      </section>
    </div>
  )
}
