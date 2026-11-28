import { useQuery, useQueryClient } from '@tanstack/react-query'
import {
  useCallback,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react'
import { httpClient, onUnauthorized } from '@/shared/api/http-client'
import { clearToken, getToken, setToken } from '@/shared/api/token-storage'
import { AuthContext } from './auth-context'
import type { AuthStatus, AuthUser } from './types'

export const AUTH_ME_QUERY_KEY = ['auth', 'me'] as const

export function AuthProvider({ children }: { children: ReactNode }) {
  const queryClient = useQueryClient()
  const [token, setTokenState] = useState<string | null>(() => getToken())
  const [sessionUser, setSessionUser] = useState<AuthUser | null>(null)

  const meQuery = useQuery({
    queryKey: [...AUTH_ME_QUERY_KEY, token],
    queryFn: ({ signal }) => httpClient.get<AuthUser>('/users/me', { signal }),
    enabled: token !== null && sessionUser === null,
  })

  const logout = useCallback(() => {
    clearToken()
    setTokenState(null)
    setSessionUser(null)
    queryClient.clear()
  }, [queryClient])

  const setSession = useCallback(
    (nextToken: string, nextUser: AuthUser) => {
      setToken(nextToken)
      setTokenState(nextToken)
      setSessionUser(nextUser)
      queryClient.setQueryData([...AUTH_ME_QUERY_KEY, nextToken], nextUser)
    },
    [queryClient],
  )

  const updateUser = useCallback(
    (nextUser: AuthUser) => {
      setSessionUser(nextUser)
      if (token) {
        queryClient.setQueryData([...AUTH_ME_QUERY_KEY, token], nextUser)
      }
    },
    [queryClient, token],
  )

  useEffect(() => {
    return onUnauthorized(() => {
      logout()
    })
  }, [logout])

  const user = sessionUser ?? (token !== null ? (meQuery.data ?? null) : null)

  let status: AuthStatus
  if (token === null) {
    status = 'unauthenticated'
  } else if (user !== null) {
    status = 'authenticated'
  } else if (meQuery.isError) {
    status = 'unauthenticated'
  } else {
    status = 'loading'
  }

  const value = useMemo(
    () => ({
      status,
      user,
      token,
      setSession,
      updateUser,
      logout,
    }),
    [status, user, token, setSession, updateUser, logout],
  )

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}
