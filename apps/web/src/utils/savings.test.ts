import { describe, expect, it } from 'vitest'
import { computeSavings } from './savings'

describe('computeSavings', () => {
  it('flotte de référence : 50 véhicules × 150 L de gazole', () => {
    const r = computeSavings({ vehicles: 50, litersPerVehicle: 150, refPrice: 1.9, targetPrice: 1.8 })
    expect(r.monthlyVolume).toBe(7500)
    expect(r.monthlySpend).toBeCloseTo(14250, 6)
    expect(r.annualSpend).toBeCloseTo(171000, 6)
    expect(r.monthlySaving).toBeCloseTo(750, 6)
    expect(r.annualSaving).toBeCloseTo(9000, 6)
  })
  it('ignore les valeurs invalides', () => {
    expect(computeSavings({ vehicles: -3, litersPerVehicle: NaN, refPrice: 1.9, targetPrice: 1.8 }).monthlySpend).toBe(0)
  })
})
