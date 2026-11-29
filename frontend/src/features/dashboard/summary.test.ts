import { describe, expect, it } from 'vitest'
import { getMonthSummary } from './summary'

describe('getMonthSummary', () => {
  it('calcula o saldo do mês em centavos (sem erro de ponto flutuante) e a fatia de cada lado', () => {
    // 320,00 − 35,90 em float daria 284.09999999999997
    expect(getMonthSummary({ received: 320.0, sent: 35.9 })).toEqual({
      receivedCents: 32000,
      sentCents: 3590,
      netCents: 28410,
      receivedPercent: 90,
      sentPercent: 10,
    })
  })

  it('saldo do mês negativo quando enviou mais do que recebeu', () => {
    const summary = getMonthSummary({ received: 50.0, sent: 150.0 })

    expect(summary.netCents).toBe(-10000)
    expect(summary.receivedPercent).toBe(25)
    expect(summary.sentPercent).toBe(75)
  })

  it('as fatias sempre somam 100', () => {
    const summary = getMonthSummary({ received: 1.0, sent: 2.0 })

    expect(summary.receivedPercent + summary.sentPercent).toBe(100)
  })

  it('sem movimentação no mês: saldo zero e sem fatias', () => {
    expect(getMonthSummary({ received: 0, sent: 0 })).toEqual({
      receivedCents: 0,
      sentCents: 0,
      netCents: 0,
      receivedPercent: 0,
      sentPercent: 0,
    })
  })
})
