import { isApiError } from '@/shared/api/api-error'
import type { PasswordChangeInput, PersonalDetailsInput } from './schemas'

export function getProfileErrorMessage(error: unknown): string {
  if (isApiError(error)) {
    switch (error.code) {
      case 'email_taken':
        return 'Este e-mail já está em uso.'
      case 'invalid_current_password':
        return 'Senha atual incorreta.'
      case 'validation_error':
        return 'Confira os campos informados.'
    }
  }
  return 'Não foi possível confirmar o salvamento. Confira seus dados antes de tentar novamente.'
}

export function mapPersonalDetailsField(
  field: string,
): keyof PersonalDetailsInput | null {
  if (field === 'name' || field === 'nome') return 'name'
  if (field === 'email') return 'email'
  return null
}

export function mapPasswordField(
  field: string,
): keyof PasswordChangeInput | null {
  if (field === 'password' || field === 'senha') return 'password'
  if (field === 'currentPassword' || field === 'senhaAtual')
    return 'currentPassword'
  return null
}
