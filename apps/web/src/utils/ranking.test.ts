import { describe, expect, it } from 'vitest'
import { rankStations } from './ranking'
import { FUELS, type FuelKey, type Station } from '../types/fuel'

function st(id: string, lat: number, gazole: number | null, status: 'available' | 'temporary_out' = 'available'): Station {
  const prices = Object.fromEntries(FUELS.map((f) => [f.key, { value: null, updatedAt: null, status: 'unknown' }])) as Station['prices']
  prices.gazole = { value: gazole, updatedAt: '2026-12-15T10:00:00+00:00', status }
  return { id, lat, lon: 2, address: '', postcode: '', city: '', region: 'X', regionCode: '1', department: '', automate24: true, hoursRaw: null, prices }
}
const base = { fuel: 'gazole' as FuelKey, origin: { lat: 48, lon: 2 }, radiusKm: 20, access: 'all' as const, sort: 'price' as const }

describe('rankStations', () => {
  it('exclut les stations en rupture même moins chères', () => {
    const r = rankStations([st('a', 48.01, 1.5, 'temporary_out'), st('b', 48.02, 1.9)], base)
    expect(r.map((x) => x.station.id)).toEqual(['b'])
  })
  it('respecte le rayon', () => {
    const r = rankStations([st('far', 49, 1.5), st('near', 48.05, 1.9)], base)
    expect(r.map((x) => x.station.id)).toEqual(['near'])
  })
  it('classe par prix croissant', () => {
    const r = rankStations([st('a', 48.01, 1.9), st('b', 48.02, 1.8)], base)
    expect(r[0].station.id).toBe('b')
  })
  it('ignore les prix absents', () => {
    expect(rankStations([st('a', 48.01, null)], base)).toHaveLength(0)
  })
})
