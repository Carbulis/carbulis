import { describe, expect, it } from 'vitest'
import { canAccess } from './authService'

describe('canAccess', () => {
  it('laisse le conducteur sur ses pages, y compris la prévision', () => {
    expect(canAccess('driver', '/conducteur')).toBe(true)
    expect(canAccess('driver', '/conducteur/previsions')).toBe(true)
  })
  it('refuse au conducteur les pages des autres profils', () => {
    expect(canAccess('driver', '/flotte')).toBe(false)
    expect(canAccess('driver', '/clientele')).toBe(false)
    expect(canAccess('driver', '/carte')).toBe(false)
  })
  it('ne confond pas un chemin voisin avec la section', () => {
    expect(canAccess('driver', '/conducteurX')).toBe(false)
    expect(canAccess('driver', '/conducteur-admin')).toBe(false)
  })
  it('refuse les pages conducteur aux autres profils', () => {
    expect(canAccess('manager', '/conducteur/previsions')).toBe(false)
    expect(canAccess('supervisor', '/conducteur')).toBe(false)
  })
  it('garde l’accès du gestionnaire et du superviseur', () => {
    expect(canAccess('manager', '/flotte/previsions')).toBe(true)
    expect(canAccess('manager', '/carte')).toBe(true)
    expect(canAccess('supervisor', '/clientele/agent')).toBe(true)
  })
})
