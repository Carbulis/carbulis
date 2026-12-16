export type Role = 'driver' | 'manager' | 'supervisor'
export interface User { id: string; email: string; name: string; role: Role; company: string }
export const ROLE_LABEL: Record<Role, string> = { driver: 'Conducteur', manager: 'Gestionnaire de flotte', supervisor: 'Chargé de clientèle Carbulis' }
export const ROLE_HOME: Record<Role, string> = { driver: '/conducteur', manager: '/flotte', supervisor: '/clientele' }
