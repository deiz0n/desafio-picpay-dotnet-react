import { reaisToCents } from '@/lib/money'

export interface MonthSummary {
  receivedCents: number
  sentCents: number
  /** Recebido − enviado; negativo quando saiu mais do que entrou. */
  netCents: number
  receivedPercent: number
  sentPercent: number
}

/**
 * Números do card "Resumo do mês". A conta é feita em centavos inteiros
 * (ADR 0017): 320,00 − 35,90 em `number` daria 284.09999999999997.
 */
export function getMonthSummary({
  received,
  sent,
}: {
  received: number
  sent: number
}): MonthSummary {
  const receivedCents = reaisToCents(received)
  const sentCents = reaisToCents(sent)
  const total = receivedCents + sentCents
  // Arredonda um lado e deriva o outro: assim as fatias sempre somam 100.
  const receivedPercent =
    total === 0 ? 0 : Math.round((receivedCents * 100) / total)

  return {
    receivedCents,
    sentCents,
    netCents: receivedCents - sentCents,
    receivedPercent,
    sentPercent: total === 0 ? 0 : 100 - receivedPercent,
  }
}
