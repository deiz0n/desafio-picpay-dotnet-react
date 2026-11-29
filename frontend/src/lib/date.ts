const MONTH_YEAR_FORMATTER = new Intl.DateTimeFormat('pt-BR', {
  month: 'long',
  year: 'numeric',
  timeZone: 'UTC',
})

const SHORT_DATE_TIME_FORMATTER = new Intl.DateTimeFormat('pt-BR', {
  day: '2-digit',
  month: '2-digit',
  year: 'numeric',
  hour: '2-digit',
  minute: '2-digit',
})

export function formatMonthYear(yearMonth: string): string {
  const match = /^(\d{4})-(\d{2})$/.exec(yearMonth.trim())
  if (!match) {
    return yearMonth
  }
  const year = Number.parseInt(match[1] ?? '0', 10)
  const month = Number.parseInt(match[2] ?? '0', 10)
  if (month < 1 || month > 12) {
    return yearMonth
  }
  const date = new Date(Date.UTC(year, month - 1, 15))
  return MONTH_YEAR_FORMATTER.format(date)
}

export function formatShortDateTime(isoString: string): string {
  const timestamp = Date.parse(isoString)
  if (Number.isNaN(timestamp)) {
    return isoString
  }
  return SHORT_DATE_TIME_FORMATTER.format(new Date(timestamp))
}

const TIME_FORMATTER = new Intl.DateTimeFormat('pt-BR', {
  hour: '2-digit',
  minute: '2-digit',
})

/** Só a hora local (HH:mm): o dia já aparece no cabeçalho do grupo. */
export function formatTime(isoString: string): string {
  const timestamp = Date.parse(isoString)
  if (Number.isNaN(timestamp)) {
    return isoString
  }
  return TIME_FORMATTER.format(new Date(timestamp))
}
