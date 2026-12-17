import { describe, expect, it } from 'vitest'
import type { Station } from '../../types/fuel'
import { indexStations, isZone, norm, searchPlaces, tankChange, verdictFor } from './forecastView'

const st = (id: string, city: string, department: string, o: Partial<Station> = {}): Station => ({
  id, city, department, region: 'Occitanie', regionCode: '76', address: `1 rue de ${city}`, postcode: '31000',
  lat: 43.6, lon: 1.44, automate24: false, hoursRaw: null, prices: {} as Station['prices'], ...o,
})

describe('norm', () => {
  it('ignore accents et majuscules', () => {
    expect(norm('Évian')).toBe('evian')
    expect(norm('  Saint-Étienne ')).toBe('saint-etienne')
  })
})

describe('searchPlaces', () => {
  const stations = [
    st('1', 'Toulouse', '31', { lat: 43.0, lon: 1.0 }),
    st('2', 'Toulouse', '31', { lat: 44.0, lon: 2.0 }),
    st('3', 'Toulouse-le-Château', '39', { region: 'Bourgogne-Franche-Comté', postcode: '39230' }),
    st('4', 'Évian-les-Bains', '74', { postcode: '74500', address: '5 avenue Neuve' }),
    st('5', 'Gaillac', '81', { address: 'Route de Toulouse' }),
  ]
  const index = indexStations(stations)

  it('refuse les requêtes de moins de 2 caractères', () => {
    expect(searchPlaces(index, '')).toEqual([])
    expect(searchPlaces(index, 'a')).toEqual([])
  })
  it('trouve une ville sans tenir compte des accents', () => {
    expect(searchPlaces(index, 'evian')[0].title).toBe('Évian-les-Bains')
    expect(searchPlaces(index, 'ÉVIAN')[0].title).toBe('Évian-les-Bains')
  })
  it('regroupe les stations d’une même ville et centre le lieu sur leur moyenne', () => {
    const toulouse = searchPlaces(index, 'toulouse').find((s) => s.title === 'Toulouse')!
    expect(toulouse.zone.lat).toBeCloseTo(43.5)
    expect(toulouse.zone.lon).toBeCloseTo(1.5)
  })
  it('classe le préfixe avant le « contient » et distingue les départements', () => {
    const keys = searchPlaces(index, 'toulouse').map((s) => s.key)
    expect(keys[0]).toBe('Toulouse|31')
    expect(keys).toContain('Toulouse-le-Château|39')
  })
  it('trouve une ville par code postal', () => {
    expect(searchPlaces(index, '745')[0].title).toBe('Évian-les-Bains')
  })
  it('propose une adresse quand la ville ne correspond pas', () => {
    const r = searchPlaces(index, 'route de toulouse')
    expect(r.map((s) => s.title)).toEqual(['Route de Toulouse'])
    expect(r[0].zone.label).toBe('Route de Toulouse, Gaillac')
  })
  it('limite le nombre de villes et d’adresses', () => {
    const many = indexStations(Array.from({ length: 20 }, (_, i) => st(`c${i}`, `Villeneuve ${i}`, String(i), { address: `${i} rue Villeneuve` })))
    expect(searchPlaces(many, 'villeneuve')).toHaveLength(5)
    const streets = indexStations(Array.from({ length: 20 }, (_, i) => st(`r${i}`, `Ville ${i}`, String(i), { address: `${i} avenue Pasteur` })))
    expect(searchPlaces(streets, 'pasteur')).toHaveLength(3)
  })
  it('renvoie une liste vide sans relevé', () => {
    expect(searchPlaces([], 'toulouse')).toEqual([])
  })
})

describe('isZone', () => {
  it('accepte une zone bien formée', () => {
    expect(isZone({ label: 'Toulouse', lat: 43.6, lon: 1.4 })).toBe(true)
  })
  it('rejette ce qui vient d’un stockage abîmé', () => {
    expect(isZone(null)).toBe(false)
    expect(isZone({ label: 'X', lat: 'a', lon: 1 })).toBe(false)
    expect(isZone({ label: '', lat: 1, lon: 1 })).toBe(false)
    expect(isZone({ label: 'X', lat: NaN, lon: 1 })).toBe(false)
    expect(isZone({ label: 'Toulouse', region: 'Occitanie' })).toBe(false)
  })
})

describe('verdictFor', () => {
  it('donne un conseil quand la fiabilité est moyenne', () => {
    expect(verdictFor('up', 'medium')).toMatchObject({ title: 'Plutôt maintenant', cautious: false })
    expect(verdictFor('down', 'medium').title).toBe('Plutôt patienter')
    expect(verdictFor('flat', 'medium').title).toBe('Pas d’urgence')
  })
  it('se limite à décrire la tendance quand la fiabilité est faible', () => {
    expect(verdictFor('up', 'low')).toMatchObject({ title: 'Tendance à la hausse', cautious: true })
    expect(verdictFor('down', 'low').title).toBe('Tendance à la baisse')
  })
  it('précise que la tendance est nationale', () => {
    expect(verdictFor('up', 'medium').text).toContain('nationale')
  })
})

describe('tankChange', () => {
  it('calcule l’écart d’un plein au centime', () => {
    expect(tankChange(0.039, 40)).toEqual({ direction: 'more', euros: 1.56 })
    expect(tankChange(-0.052, 40)).toEqual({ direction: 'less', euros: 2.08 })
  })
  it('ne montre jamais un écart de 0,00 €', () => {
    expect(tankChange(0.0001, 40)).toEqual({ direction: 'same', euros: 0 })
    expect(tankChange(0, 40)).toEqual({ direction: 'same', euros: 0 })
  })
})
