import { describe, expect, it } from 'vitest'
import { forecast7, type SeriesPoint } from './forecast'

const mk = (n: number, f: (i: number) => number, count = 500): SeriesPoint[] =>
  Array.from({ length: n }, (_, i) => ({ date: new Date(Date.UTC(2026, 11, 1 + i)).toISOString().slice(0, 10), value: f(i), n: count }))

describe('forecast7', () => {
  it('refuse une prévision si données insuffisantes', () => {
    const r = forecast7(mk(4, () => 2))
    expect(r.ok).toBe(false)
    expect(r.points).toHaveLength(0)
  })
  it('ignore les jours à faible effectif', () => {
    expect(forecast7(mk(12, () => 2, 10)).ok).toBe(false)
  })
  it('détecte une baisse régulière', () => {
    const r = forecast7(mk(12, (i) => 2.1 - 0.01 * i))
    expect(r.ok).toBe(true)
    expect(r.trend).toBe('down')
    expect(r.points).toHaveLength(7)
    expect(r.points[6].value).toBeLessThan(2.1 - 0.01 * 11)
    expect(r.points[0].low).toBeLessThanOrEqual(r.points[0].value)
  })
})
