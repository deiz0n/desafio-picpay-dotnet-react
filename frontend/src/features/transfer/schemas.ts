import { z } from 'zod'
import { stripNonDigits } from '@/lib/document'

// NUMERIC(15,2), em reais, conforme ADR 0017.
const MAX_AMOUNT_CENTS = 999_999_999_999_999
const EMAIL_REGEX = /^[^@\s]+@[^@\s]+\.[^@\s]+$/

export const amountInCentsSchema = z
  .number()
  .int('Informe um valor em centavos inteiros.')
  .positive('Informe um valor maior que zero.')
  .max(MAX_AMOUNT_CENTS, 'O valor excede o limite suportado.')

export const recipientSearchSchema = z
  .string()
  .trim()
  .max(254, 'Informe um e-mail, CPF ou CNPJ válido.')
  .transform((value) => {
    if (value.includes('@')) return value.toLowerCase()
    return /^[\d.\-/\s]+$/.test(value) ? stripNonDigits(value) : value
  })
  .refine(
    (value) => EMAIL_REGEX.test(value) || /^(\d{11}|\d{14})$/.test(value),
    'Informe o e-mail completo, CPF ou CNPJ do destinatário.',
  )

const amountSchema = z
  .string()
  .trim()
  .regex(
    /^\d+(?:[,.]\d{1,2})?$/,
    'Informe um valor com até duas casas decimais, sem separador de milhares.',
  )
  .transform((value) => {
    const [whole = '0', fraction = ''] = value.split(/[,.]/)
    return Number(`${whole}${fraction.padEnd(2, '0')}`)
  })
  .pipe(amountInCentsSchema)

export const transferFormSchema = z.object({
  recipientSearch: recipientSearchSchema,
  amount: amountSchema,
})

export type TransferFormInput = z.input<typeof transferFormSchema>
export type TransferFormValues = z.output<typeof transferFormSchema>
