import { createContext, useContext, useState, type ReactNode } from 'react'
import type { User } from '../../types/app'
import { demoAuthService } from '../../services/auth/authService'

const svc = demoAuthService // point de branchement d'un vrai backend
interface Ctx { user: User | null; login: (e: string, p: string) => Promise<User>; logout: () => Promise<void> }
const C = createContext<Ctx | null>(null)

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(() => svc.restore())
  const value: Ctx = {
    user,
    login: async (e, p) => { const u = await svc.login(e, p); setUser(u); return u },
    logout: async () => { await svc.logout(); setUser(null) },
  }
  return <C.Provider value={value}>{children}</C.Provider>
}
export function useAuth() { const v = useContext(C); if (!v) throw new Error('useAuth hors AuthProvider'); return v }
