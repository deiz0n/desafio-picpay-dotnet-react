import { useMemo, useState, type ReactNode } from 'react'
import { NotificationsDrawerContext } from './drawer-context'

export function NotificationsDrawerProvider({
  children,
}: {
  children: ReactNode
}) {
  const [open, setOpen] = useState(false)
  const value = useMemo(() => ({ open, setOpen }), [open])
  return (
    <NotificationsDrawerContext value={value}>
      {children}
    </NotificationsDrawerContext>
  )
}
