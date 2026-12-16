import type { Role, User } from '../../types/app'

/**
 * ⚠ DÉMONSTRATION UNIQUEMENT — pas une authentification sécurisée.
 * Les comptes et mots de passe ci-dessous sont publics (présents dans le code source) et l'état de session
 * est stocké dans le navigateur : n'importe qui peut le modifier. Aucun contrôle d'accès réel.
 *
 * Production : remplacer `demoAuthService` par une implémentation de `AuthService` appelant un backend
 * (OIDC/SSO ou session cookie HttpOnly), avec autorisations vérifiées CÔTÉ SERVEUR pour chaque ressource.
 */
export interface AuthService {
  login(email: string, password: string): Promise<User>
  logout(): Promise<void>
  restore(): User | null
}

interface Account extends User { password: string }
export const DEMO_ACCOUNTS: Account[] = [
  { id: 'u-driver', email: 'conducteur@carbulis.demo', password: 'Conducteur-demo1', name: 'Karim Benali', role: 'driver', company: 'Lemaire Transports (démo)' },
  { id: 'u-manager', email: 'flotte@carbulis.demo', password: 'Flotte-demo1', name: 'Sophie Marchand', role: 'manager', company: 'Lemaire Transports (démo)' },
  { id: 'u-sup', email: 'clientele@carbulis.demo', password: 'Clientele-demo1', name: 'Julien Roche', role: 'supervisor', company: 'Carbulis' },
]

const KEY = 'carbulis.session.v1'
export const demoAuthService: AuthService = {
  async login(email, password) {
    await new Promise((r) => setTimeout(r, 250))
    const a = DEMO_ACCOUNTS.find((x) => x.email === email.trim().toLowerCase() && x.password === password)
    if (!a) throw new Error('Email ou mot de passe incorrect.')
    const { password: _p, ...user } = a
    localStorage.setItem(KEY, JSON.stringify(user))
    return user
  },
  async logout() { localStorage.removeItem(KEY) },
  restore() {
    try { return JSON.parse(localStorage.getItem(KEY) ?? 'null') } catch { return null }
  },
}
export const canAccess = (role: Role, path: string) => {
  const allowed: Record<Role, string[]> = {
    driver: ['/conducteur'],
    manager: ['/flotte', '/carte'],
    supervisor: ['/clientele'],
  }
  return allowed[role].some((p) => path === p || path.startsWith(p + '/'))
}
