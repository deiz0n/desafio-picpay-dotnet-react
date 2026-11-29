import { useRef } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useAuth } from '@/features/auth/auth-context'
import { isApiError } from '@/shared/api/api-error'
import { getToken } from '@/shared/api/token-storage'
import {
  fetchNotifications,
  markAllNotificationsRead,
  markNotificationRead,
} from './api'

export const notificationsQueryKey = (userId: number | null) =>
  ['notifications', 'me', userId] as const

type ReadAction = { kind: 'one'; id: number } | { kind: 'all' }
type ReadCommand = ReadAction & { userId: number; token: string }

export function useNotifications() {
  const { user, token, status } = useAuth()
  const queryClient = useQueryClient()
  const activeRead = useRef<ReadCommand | null>(null)
  const authenticated =
    status === 'authenticated' && user !== null && token !== null

  async function refresh(command: ReadCommand) {
    if (getToken() !== command.token) return
    const filters = {
      queryKey: notificationsQueryKey(command.userId),
      exact: true,
    }
    await queryClient.cancelQueries(filters)
    if (getToken() === command.token)
      await queryClient.invalidateQueries(filters)
  }

  const readMutation = useMutation({
    retry: false,
    gcTime: 0,
    mutationFn: async (command: ReadCommand) => {
      if (getToken() !== command.token) throw new Error('Sessão alterada.')
      await queryClient.cancelQueries({
        queryKey: notificationsQueryKey(command.userId),
        exact: true,
      })
      if (getToken() !== command.token) throw new Error('Sessão alterada.')
      return command.kind === 'one'
        ? markNotificationRead(command.id)
        : markAllNotificationsRead()
    },
    onSuccess: (_data, command) => refresh(command),
    onError: async (error, command) => {
      if (isApiError(error) && error.status === 404) await refresh(command)
    },
  })

  const belongsToSession =
    readMutation.variables?.userId === user?.id &&
    readMutation.variables?.token === token
  const isMarking = belongsToSession && readMutation.isPending
  const query = useQuery({
    queryKey: notificationsQueryKey(user?.id ?? null),
    enabled: authenticated,
    queryFn: ({ signal }) => {
      if (!authenticated || getToken() !== token)
        throw new Error('Sessão alterada.')
      return fetchNotifications(signal)
    },
    refetchInterval: authenticated && !isMarking ? 30_000 : false,
    refetchIntervalInBackground: false,
    refetchOnWindowFocus: true,
  })

  async function runRead(action: ReadAction) {
    if (!authenticated) return false
    if (
      activeRead.current?.userId === user.id &&
      activeRead.current.token === token
    )
      return false
    const command: ReadCommand = { ...action, userId: user.id, token }
    activeRead.current = command
    try {
      await readMutation.mutateAsync(command)
      return true
    } finally {
      if (activeRead.current === command) activeRead.current = null
    }
  }

  const items = query.data ?? []
  const hasCachedData = query.data !== undefined

  return {
    items,
    unreadCount: items.filter((item) => !item.read).length,
    isInitialLoading: query.isLoading && !hasCachedData,
    isInitialError: query.isError && !hasCachedData,
    isRefreshError: query.isError && hasCachedData,
    refetch: () => query.refetch(),
    isMarking,
    readError: belongsToSession ? readMutation.error : null,
    clearReadError: readMutation.reset,
    markRead: (id: number) => runRead({ kind: 'one', id }),
    markAllRead: () => runRead({ kind: 'all' }),
  }
}
