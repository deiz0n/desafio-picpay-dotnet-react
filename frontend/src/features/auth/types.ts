export type UserType = 'common' | 'merchant'

export interface AuthUser {
  id: number
  name: string
  email: string
  document: string
  type: UserType
}

export type AuthStatus = 'loading' | 'authenticated' | 'unauthenticated'

export interface AuthContextValue {
  status: AuthStatus
  user: AuthUser | null
  token: string | null
  setSession: (token: string, user: AuthUser) => void
  updateUser: (user: AuthUser) => void
  logout: () => void
}
