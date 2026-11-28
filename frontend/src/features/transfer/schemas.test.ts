import { describe, expect, it } from 'vitest'
import { recipientSearchSchema, transferFormSchema } from './schemas'

describe('schemas de transferência', () => {
  it.each([
    ['  BRUNO+CONTA@DUDUPAY.TEST  ', 'bruno+conta@dudupay.test'],
    [' 111.444.777-35 ', '11144477735'],
    ['11.222.333/0001-81', '11222333000181'],
    ['11144477735', '11144477735'],
  ])('normaliza a busca exata %s para %s', (input, expected) => {
    expect(recipientSearchSchema.parse(input)).toBe(expected)
  })

  it.each(['', '  ', 'bruno', 'bruno@', '123', 'abc11144477735'])(
    'rejeita busca incompleta ou inválida: %s',
    (input) => {
      expect(recipientSearchSchema.safeParse(input).success).toBe(false)
    },
  )

  it.each([
    ['10,50', 1050],
    ['10.50', 1050],
    ['0,01', 1],
    ['0.29', 29],
    ['100', 10000],
    [' 001,2 ', 120],
    ['9999999999999,99', 999999999999999],
  ])('converte o valor %s exatamente para %i centavos', (amount, expected) => {
    const result = transferFormSchema.parse({
      recipientSearch: 'bruno@dudupay.test',
      amount,
    })
    expect(result.amount).toBe(expected)
    expect(Number.isSafeInteger(result.amount)).toBe(true)
  })

  it.each([
    '',
    '0',
    '0,00',
    '-1',
    'NaN',
    'Infinity',
    '1e3',
    '0,001',
    '1.000,00',
    '1,000.00',
    'R$ 10,00',
    '10000000000000',
    '90071992547409,92',
  ])('rejeita valor inválido ou acima da precisão suportada: %s', (amount) => {
    const result = transferFormSchema.safeParse({
      recipientSearch: 'bruno@dudupay.test',
      amount,
    })
    expect(result.success).toBe(false)
    if (!result.success) {
      expect(result.error.issues[0]?.path).toEqual(['amount'])
    }
  })
})
