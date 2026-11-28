import type { AuthUser } from '@/features/auth/types'
import {
  passwordChangeSchema,
  personalDetailsSchema,
  type PasswordChangeInput,
  type PasswordPatch,
  type PersonalDetailsInput,
  type PersonalDetailsPatch,
} from './schemas'

export function buildPersonalDetailsPatch(
  input: PersonalDetailsInput,
  current: Pick<AuthUser, 'name' | 'email'>,
): PersonalDetailsPatch | null {
  const values = personalDetailsSchema.parse(input)
  const patch: PersonalDetailsPatch = {}
  if (values.name !== current.name) patch.name = values.name
  if (values.email !== current.email) patch.email = values.email
  return Object.keys(patch).length > 0 ? patch : null
}

export function buildPasswordPatch(input: PasswordChangeInput): PasswordPatch {
  const { currentPassword, password } = passwordChangeSchema.parse(input)
  return { currentPassword, password }
}
