import { lazy, Suspense, type ReactNode } from 'react'
import { Navigate, Route, Routes, useLocation } from 'react-router-dom'
import { useAuth } from './features/auth/AuthContext'
import { ROLE_HOME } from './types/app'
import { canAccess } from './services/auth/authService'
import AppShell from './layouts/AppShell'
import Login from './pages/Login'

const DriverPage = lazy(() => import('./features/driver/DriverPage'))
const DriverForecast = lazy(() => import('./features/driver/DriverForecast'))
const Dashboard = lazy(() => import('./features/fleet/Dashboard'))
const History = lazy(() => import('./features/fleet/History'))
const Forecast = lazy(() => import('./features/fleet/Forecast'))
const Simulator = lazy(() => import('./features/fleet/Simulator'))
const Report = lazy(() => import('./features/fleet/Report'))
const Validation = lazy(() => import('./features/validation/ValidationPage'))
const AgentChat = lazy(() => import('./features/supervisor/AgentChat'))
const ClientReports = lazy(() => import('./features/supervisor/ClientReports'))
const Sources = lazy(() => import('./features/supervisor/Sources'))

function Guard({ children }: { children: ReactNode }) {
  const { user } = useAuth()
  const loc = useLocation()
  if (!user) return <Navigate to="/connexion" replace state={{ from: loc.pathname }} />
  if (!canAccess(user.role, loc.pathname)) return <Navigate to={ROLE_HOME[user.role]} replace />
  return <>{children}</>
}

export default function App() {
  const { user } = useAuth()
  return (
    <Suspense fallback={<p className="p-6 text-sm text-muted" role="status">Chargement…</p>}>
      <Routes>
        <Route path="/connexion" element={user ? <Navigate to={ROLE_HOME[user.role]} replace /> : <Login />} />
        <Route element={<Guard><AppShell /></Guard>}>
          <Route path="/conducteur" element={<DriverPage />} />
          <Route path="/conducteur/previsions" element={<DriverForecast />} />
          <Route path="/carte" element={<DriverPage />} />
          <Route path="/flotte" element={<Dashboard />} />
          <Route path="/flotte/historique" element={<History />} />
          <Route path="/flotte/previsions" element={<Forecast />} />
          <Route path="/flotte/simulateur" element={<Simulator />} />
          <Route path="/flotte/rapport" element={<Report />} />
          <Route path="/clientele" element={<Validation />} />
          <Route path="/clientele/agent" element={<AgentChat />} />
          <Route path="/clientele/rapports" element={<ClientReports />} />
          <Route path="/clientele/sources" element={<Sources />} />
        </Route>
        <Route path="*" element={<Navigate to={user ? ROLE_HOME[user.role] : '/connexion'} replace />} />
      </Routes>
    </Suspense>
  )
}
