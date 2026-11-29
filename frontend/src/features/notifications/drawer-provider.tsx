import { useMemo, useState, type ReactNode } from 'react'
import { useAuth } from '@/features/auth/auth-context'
import { NotificationsDrawerContext } from './drawer-context'

export function NotificationsDrawerProvider({
  children,
}: {
  children: ReactNode
}) {
  const { status } = useAuth()
  const [open, setOpen] = useState(false)
  const [previousStatus, setPreviousStatus] = useState(status)

  // A sessão terminou (logout ou 401): o drawer fecha junto. Sem isso o `open`
  // sobreviveria aqui em cima e o drawer reabriria sozinho no próximo login.
  // Ajuste de estado durante o render (padrão da doc do React), não useEffect:
  // assim não há um render intermediário com o drawer aberto.
  if (status !== previousStatus) {
    setPreviousStatus(status)
    if (status !== 'authenticated') setOpen(false)
  }

  const value = useMemo(() => ({ open, setOpen }), [open])
  return (
    <NotificationsDrawerContext value={value}>
      {children}
    </NotificationsDrawerContext>
  )
}
