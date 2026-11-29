import { httpClient } from '@/shared/api/http-client'
import type { NotificationItem } from './types'

export function fetchNotifications(signal?: AbortSignal) {
  return httpClient.get<NotificationItem[]>('/notifications', { signal })
}

export function markNotificationRead(id: number) {
  if (!Number.isSafeInteger(id) || id <= 0) {
    return Promise.reject(
      new RangeError('Identificador de notificação inválido.'),
    )
  }
  return httpClient.patch<NotificationItem>(`/notifications/${id}`, {
    read: true,
  })
}

export function markAllNotificationsRead() {
  return httpClient.post<void>('/notifications/read-all')
}
