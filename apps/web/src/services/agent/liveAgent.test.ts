import { describe, expect, it } from 'vitest'
import { replyFromAnswer } from './liveAgent'

describe('replyFromAnswer', () => {
  it('shows a refusal as-is, without sources', () => {
    const r = replyFromAnswer({ text: 'Je ne peux répondre qu’aux questions sur les carburants.', refused: true, toolCalls: [] })
    expect(r.title).toBe('Hors du cadre de l’agent')
    expect(r.sources).toEqual([])
    expect(r.paragraphs).toHaveLength(1)
  })

  it('cites the tools that really answered, once each, and splits paragraphs', () => {
    const r = replyFromAnswer({
      text: 'Premier.\n\nSecond.',
      toolCalls: [{ tool: 'get-live-prices', status: 'ok' }, { tool: 'get-live-prices', status: 'ok' }, { tool: 'read-forecasts', status: 'ok' }],
    })
    expect(r.paragraphs).toEqual(['Premier.', 'Second.'])
    expect(r.sources.map((s) => s.kind)).toEqual(['official', 'forecast'])
  })

  it('flags a failed source and the call budget in the limits', () => {
    const r = replyFromAnswer({ text: 'Ok.', budgetReached: true, toolCalls: [{ tool: 'geocode-address', status: 'error' }] })
    expect(r.limits).toContain('Limite d’appels atteinte')
    expect(r.limits).toContain('incomplète')
    expect(r.sources).toEqual([])
  })

  it('always warns that an AI answer must be checked when nothing went wrong', () => {
    expect(replyFromAnswer({ text: 'Ok.', toolCalls: [] }).limits).toContain('à vérifier')
  })
})
