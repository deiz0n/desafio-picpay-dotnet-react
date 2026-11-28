import { z } from 'zod'
import { isValidCnpj, isValidCpf, stripNonDigits } from '@/lib/document'

const EMAIL_REGEX = /^[^@\s]+@[^@\s]+\.[^@\s]+$/

export const loginSchema = z.object({
  email: z
    .string()
    .trim()
    .toLowerCase()
    .min(1, 'Informe o seu e-mail.')
    .max(254, 'O e-mail deve ter no máximo 254 caracteres.')
    .regex(EMAIL_REGEX, 'Informe um e-mail válido.'),
  password: z.string().min(1, 'Informe a sua senha.'),
})

export type LoginFormInput = z.input<typeof loginSchema>
export type LoginFormValues = z.output<typeof loginSchema>

export const registerSchema = z
  .object({
    type: z.enum(['common', 'merchant']),
    name: z
      .string()
      .trim()
      .min(1, 'Informe o nome completo.')
      .max(100, 'O nome deve ter no máximo 100 caracteres.'),
    document: z.string().transform((value) => stripNonDigits(value)),
    email: z
      .string()
      .trim()
      .toLowerCase()
      .min(1, 'Informe um e-mail válido.')
      .max(254, 'O e-mail deve ter no máximo 254 caracteres.')
      .regex(EMAIL_REGEX, 'Informe um e-mail válido.'),
    password: z
      .string()
      .min(8, 'A senha deve ter entre 8 e 100 caracteres.')
      .max(100, 'A senha deve ter entre 8 e 100 caracteres.'),
    confirmPassword: z.string().min(1, 'Confirme a sua senha.'),
  })
  .superRefine((data, ctx) => {
    if (data.type === 'common') {
      if (data.document.length !== 11) {
        ctx.addIssue({
          code: 'custom',
          path: ['document'],
          message: 'Usuário comum deve informar um CPF (11 dígitos).',
        })
      } else if (!isValidCpf(data.document)) {
        ctx.addIssue({
          code: 'custom',
          path: ['document'],
          message: 'CPF inválido.',
        })
      }
    } else {
      if (data.document.length !== 14) {
        ctx.addIssue({
          code: 'custom',
          path: ['document'],
          message: 'Lojista deve informar um CNPJ (14 dígitos).',
        })
      } else if (!isValidCnpj(data.document)) {
        ctx.addIssue({
          code: 'custom',
          path: ['document'],
          message: 'CNPJ inválido.',
        })
      }
    }

    if (
      data.confirmPassword.length > 0 &&
      data.password !== data.confirmPassword
    ) {
      ctx.addIssue({
        code: 'custom',
        path: ['confirmPassword'],
        message: 'As senhas não conferem.',
      })
    }
  })

export type RegisterFormInput = z.input<typeof registerSchema>
export type RegisterFormValues = z.output<typeof registerSchema>
