import { useMutation } from '@tanstack/react-query'
import { useAuth } from '@/features/auth/auth-context'
import type { AuthUser } from '@/features/auth/types'
import { httpClient } from '@/shared/api/http-client'
import { getToken } from '@/shared/api/token-storage'
import {
  passwordPatchSchema,
  personalDetailsPatchSchema,
  type ProfilePatch,
} from './schemas'

export async function updateProfile(patch: ProfilePatch): Promise<AuthUser> {
  const payload =
    'password' in patch || 'currentPassword' in patch
      ? passwordPatchSchema.parse(patch)
      : personalDetailsPatchSchema.parse(patch)
  const response = await httpClient.patch<AuthUser>('/users/me', payload)
  // A sessão só recebe os campos públicos previstos no contrato.
  return {
    id: response.id,
    name: response.name,
    email: response.email,
    document: response.document,
    type: response.type,
  }
}

export function useUpdateProfileMutation() {
  const { user, token, updateUser } = useAuth()
  return useMutation({
    mutationFn: updateProfile,
    scope: { id: 'profile-update' },
    retry: false,
    gcTime: 0,
    onSuccess: (updated) => {
      if (token !== null && getToken() === token && user?.id === updated.id) {
        updateUser(updated)
      }
    },
  })
}
