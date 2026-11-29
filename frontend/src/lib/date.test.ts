import { describe, expect, it } from 'vitest'
import { formatMonthYear, formatShortDateTime, formatTime } from './date'

describe('date', () => {
  it('formata mês YYYY-MM e datas ISO 8601 em português (pt-BR)', () => {
    expect(formatMonthYear('2026-11')).toBe('novembro de 2026')
    expect(formatMonthYear('2026-01')).toBe('janeiro de 2026')
    expect(formatMonthYear('invalido')).toBe('invalido')

    const formatted = formatShortDateTime('2026-11-15T14:30:00.000Z')
    expect(formatted).toMatch(/\d{2}\/\d{2}\/\d{4}/)
  })

  it('formatTime devolve só a hora local HH:mm e preserva entrada inválida', () => {
    expect(formatTime(new Date(2026, 10, 4, 9, 5).toISOString())).toBe('09:05')
    expect(formatTime('invalido')).toBe('invalido')
  })
})
