export interface NotificationItem {
  id: number
  type: 'transfer_received'
  transferId: number
  from: { id: number; name: string }
  value: number
  read: boolean
  createdAt: string
}
