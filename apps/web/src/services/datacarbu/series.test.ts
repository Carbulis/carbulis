import { afterEach, describe, expect, it, vi } from 'vitest'

async function load(env: Record<string, string>) {
  vi.resetModules()
  for (const [k, v] of Object.entries(env)) vi.stubEnv(k, v)
  return { client: await import('./client'), series: await import('./series') }
}
afterEach(() => { vi.unstubAllEnvs(); vi.unstubAllGlobals() })

const ok = (body: unknown) => ({ ok: true, status: 200, json: async () => body }) as Response

describe('client API DATACarbu', () => {
  it('est désactivé sans réglage', async () => {
    const { client } = await load({ VITE_DATACARBU_API_URL: '', VITE_DATACARBU_API_KEY: '' })
    expect(client.apiEnabled).toBe(false)
    await expect(client.apiGet('/v1/carburants')).rejects.toThrow()
  })
  it('envoie la clé en en-tête et convertit la série', async () => {
    const { series } = await load({ VITE_DATACARBU_API_URL: 'https://api.test/', VITE_DATACARBU_API_KEY: 'k' })
    const f = vi.fn().mockResolvedValue(ok({ serie: [{ jour: '2026-12-01', prix_moyen: 1.75, nb_stations: 9000 }] }))
    vi.stubGlobal('fetch', f)
    const rows = await series.fetchApiSeries('e10', 30)
    expect(rows).toEqual([{ date: '2026-12-01', value: 1.75, n: 9000 }])
    expect(f.mock.calls[0][0]).toBe('https://api.test/v1/prix/historique?carburant=E10&jours=30')
    expect((f.mock.calls[0][1] as RequestInit).headers).toMatchObject({ 'X-API-Key': 'k' })
  })
  it('convertit la prévision, et renvoie null si 404', async () => {
    const { series } = await load({ VITE_DATACARBU_API_URL: 'https://api.test', VITE_DATACARBU_API_KEY: 'k' })
    const pts = Array.from({ length: 7 }, (_, i) => ({ date_cible: `2026-12-${17 + i}`, prix_prevu: 1.8, prix_bas: 1.78, prix_haut: 1.82 }))
    vi.stubGlobal('fetch', vi.fn().mockResolvedValueOnce(ok({ tendance: 'down', confiance: 'medium', jours_utilises: 12, points: pts })))
    const fc = await series.fetchApiForecast('gazole')
    expect(fc?.ok).toBe(true)
    expect(fc?.trend).toBe('down')
    expect(fc?.points).toHaveLength(7)
    vi.stubGlobal('fetch', vi.fn().mockResolvedValueOnce({ ok: false, status: 404, json: async () => ({}) } as Response))
    expect(await series.fetchApiForecast('gazole')).toBeNull()
  })
})
