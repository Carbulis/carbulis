export interface SavingsInput { vehicles: number; litersPerVehicle: number; refPrice: number; targetPrice: number }
export interface SavingsResult {
  monthlyVolume: number; monthlySpend: number; annualSpend: number
  perLiter: number; monthlySaving: number; annualSaving: number
  targetMonthlySpend: number; targetAnnualSpend: number
}
const clamp = (n: number) => (Number.isFinite(n) && n > 0 ? n : 0)

export function computeSavings(i: SavingsInput): SavingsResult {
  const monthlyVolume = clamp(i.vehicles) * clamp(i.litersPerVehicle)
  const monthlySpend = monthlyVolume * clamp(i.refPrice)
  const perLiter = clamp(i.refPrice) - clamp(i.targetPrice)
  const monthlySaving = monthlyVolume * perLiter
  return {
    monthlyVolume, monthlySpend, annualSpend: monthlySpend * 12, perLiter,
    monthlySaving, annualSaving: monthlySaving * 12,
    targetMonthlySpend: monthlyVolume * clamp(i.targetPrice),
    targetAnnualSpend: monthlyVolume * clamp(i.targetPrice) * 12,
  }
}
