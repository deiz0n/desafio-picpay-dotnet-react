import { describe, expect, it } from 'vitest'
import type { TransactionItem } from './api'
import { groupTransactionsByDay } from './group-by-day'

// Datas em horário LOCAL (new Date(ano, mês, dia, hora)): o agrupamento é pelo
// dia de quem está olhando a tela, então o teste não pode depender do fuso.
const NOW = new Date(2026, 10, 28, 15, 0) // 28/11/2026 15:00

function tx(id: number, date: Date): TransactionItem {
  return {
    id,
    kind: 'received',
    value: 10,
    counterparty: { id: 2, name: 'Carla Dias' },
    createdAt: date.toISOString(),
  }
}

describe('groupTransactionsByDay', () => {
  it('rotula hoje, ontem e dias anteriores, mantendo a ordem recebida', () => {
    const items = [
      tx(5, new Date(2026, 10, 28, 9, 0)),
      tx(4, new Date(2026, 10, 28, 0, 5)),
      tx(3, new Date(2026, 10, 27, 23, 59)),
      tx(2, new Date(2026, 10, 12, 18, 0)),
      tx(1, new Date(2026, 10, 1, 10, 0)),
    ]

    const groups = groupTransactionsByDay(items, NOW)

    expect(groups.map((group) => group.label)).toEqual([
      'Hoje',
      'Ontem',
      '12 de nov.',
      '1 de nov.',
    ])
    expect(groups[0]?.items.map((item) => item.id)).toEqual([5, 4])
    expect(groups[1]?.items.map((item) => item.id)).toEqual([3])
    // Posição do 1º item de cada grupo na lista inteira (para a cascata).
    expect(groups.map((group) => group.startIndex)).toEqual([0, 2, 3, 4])
  })

  it('mostra o ano quando o dia é de outro ano', () => {
    const groups = groupTransactionsByDay(
      [tx(1, new Date(2025, 11, 31, 12, 0))],
      new Date(2026, 0, 2, 12, 0),
    )

    expect(groups.map((group) => group.label)).toEqual(['31 de dez. de 2025'])
  })

  it('"Ontem" atravessa a virada do mês e do ano', () => {
    const groups = groupTransactionsByDay(
      [tx(1, new Date(2025, 11, 31, 22, 0))],
      new Date(2026, 0, 1, 8, 0),
    )

    expect(groups.map((group) => group.label)).toEqual(['Ontem'])
  })

  it('devolve lista vazia sem movimentações', () => {
    expect(groupTransactionsByDay([], NOW)).toEqual([])
  })
})
