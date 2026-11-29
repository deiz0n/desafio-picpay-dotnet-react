import type { TransactionItem } from './api'

export interface TransactionDayGroup {
  /** Dia local no formato AAAA-MM-DD (estável para `key` do React). */
  key: string
  label: string
  /** Posição do primeiro item do grupo na lista inteira. */
  startIndex: number
  items: TransactionItem[]
}

const DAY_MONTH = new Intl.DateTimeFormat('pt-BR', {
  day: 'numeric',
  month: 'short',
})

const DAY_MONTH_YEAR = new Intl.DateTimeFormat('pt-BR', {
  day: 'numeric',
  month: 'short',
  year: 'numeric',
})

function localDayKey(date: Date): string {
  const month = String(date.getMonth() + 1).padStart(2, '0')
  const day = String(date.getDate()).padStart(2, '0')
  return `${date.getFullYear()}-${month}-${day}`
}

/**
 * Agrupa as movimentações pelo dia LOCAL de quem está vendo ("Hoje", "Ontem",
 * "12 de nov."), como nos extratos de banco. Mantém a ordem recebida da API
 * (mais recentes primeiro). `now` é parâmetro para o teste controlar o "hoje".
 */
export function groupTransactionsByDay(
  items: TransactionItem[],
  now: Date = new Date(),
): TransactionDayGroup[] {
  const today = localDayKey(now)
  // new Date(ano, mês, dia − 1) já resolve a virada de mês e de ano.
  const yesterday = localDayKey(
    new Date(now.getFullYear(), now.getMonth(), now.getDate() - 1),
  )

  const groups: TransactionDayGroup[] = []
  for (const [index, item] of items.entries()) {
    const date = new Date(item.createdAt)
    const key = localDayKey(date)
    const last = groups.at(-1)
    if (last?.key === key) {
      last.items.push(item)
      continue
    }
    const label =
      key === today
        ? 'Hoje'
        : key === yesterday
          ? 'Ontem'
          : date.getFullYear() === now.getFullYear()
            ? DAY_MONTH.format(date)
            : DAY_MONTH_YEAR.format(date)
    groups.push({ key, label, startIndex: index, items: [item] })
  }
  return groups
}
