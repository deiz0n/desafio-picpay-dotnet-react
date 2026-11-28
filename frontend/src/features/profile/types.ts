import type { AuthUser } from '@/features/auth/types'
import type { ProfilePatch } from './schemas'

export interface ProfileFormProps {
  busy: boolean
  onSave: (patch: ProfilePatch) => Promise<AuthUser | null>
}

export type ProfileFeedback = {
  kind: 'success' | 'error'
  message: string
} | null
