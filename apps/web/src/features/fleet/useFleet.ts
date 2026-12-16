import type { FuelKey } from '../../types/fuel'
import { useLocalState } from '../../hooks/useLocalState'
export interface FleetParams { vehicles: number; litersPerVehicle: number; fuel: FuelKey; region: string }
export const DEFAULT_FLEET: FleetParams = { vehicles: 50, litersPerVehicle: 150, fuel: 'gazole', region: 'Hauts-de-France' }
export const useFleet = () => useLocalState<FleetParams>('carbulis.fleet.v1', DEFAULT_FLEET)
