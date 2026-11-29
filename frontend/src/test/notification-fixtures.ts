import type { NotificationItem } from '@/features/notifications/types'

export const UNREAD_NOTIFICATION: NotificationItem = {
  id: 1,
  type: 'transfer_received',
  transferId: 7,
  from: { id: 2, name: 'Bruno Lima' },
  value: 50,
  read: false,
  createdAt: '2026-11-28T12:00:00.000Z',
}

export const READ_NOTIFICATION: NotificationItem = {
  id: 2,
  type: 'transfer_received',
  transferId: 6,
  from: { id: 3, name: 'Carla Dias' },
  value: 20,
  read: true,
  createdAt: '2026-11-28T11:00:00.000Z',
}

export const NEW_NOTIFICATION: NotificationItem = {
  ...UNREAD_NOTIFICATION,
  id: 3,
  transferId: 8,
  value: 10,
  createdAt: '2026-11-28T13:00:00.000Z',
}
