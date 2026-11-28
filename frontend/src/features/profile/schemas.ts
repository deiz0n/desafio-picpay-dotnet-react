import { z } from 'zod'

const EMAIL_REGEX = /^[^@\s]+@[^@\s]+\.[^@\s]+$/

export const personalDetailsSchema = z.object({
  name: z
    .string()
    .trim()
    .min(1, 'Informe o nome completo.')
    .max(100, 'O nome deve ter no máximo 100 caracteres.'),
  email: z
    .string()
    .trim()
    .toLowerCase()
    .min(1, 'Informe o seu e-mail.')
    .max(254, 'O e-mail deve ter no máximo 254 caracteres.')
    .regex(EMAIL_REGEX, 'Informe um e-mail válido.'),
})

export const passwordPatchSchema = z.object({
  currentPassword: z.string().min(1, 'Informe a senha atual.'),
  password: z
    .string()
    .min(8, 'A nova senha deve ter entre 8 e 100 caracteres.')
    .max(100, 'A nova senha deve ter entre 8 e 100 caracteres.'),
})

export const passwordChangeSchema = passwordPatchSchema
  .extend({
    confirmPassword: z.string().min(1, 'Confirme a nova senha.'),
  })
  .superRefine((values, context) => {
    if (
      values.confirmPassword.length > 0 &&
      values.password !== values.confirmPassword
    ) {
      context.addIssue({
        code: 'custom',
        path: ['confirmPassword'],
        message: 'As senhas não conferem.',
      })
    }
  })

export const personalDetailsPatchSchema = personalDetailsSchema
  .partial()
  .refine(
    (values) => values.name !== undefined || values.email !== undefined,
    'Altere o nome ou o e-mail antes de salvar.',
  )

export type PersonalDetailsInput = z.input<typeof personalDetailsSchema>
export type PersonalDetailsValues = z.output<typeof personalDetailsSchema>
export type PasswordChangeInput = z.input<typeof passwordChangeSchema>
export type PasswordChangeValues = z.output<typeof passwordChangeSchema>
export type PersonalDetailsPatch = z.output<typeof personalDetailsPatchSchema>
export type PasswordPatch = z.output<typeof passwordPatchSchema>
export type ProfilePatch =
  | (PersonalDetailsPatch & { password?: never; currentPassword?: never })
  | (PasswordPatch & { name?: never; email?: never })
