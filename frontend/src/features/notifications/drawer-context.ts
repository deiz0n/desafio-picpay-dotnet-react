import { createContext, useContext } from 'react'

export interface NotificationsDrawerState {
  open: boolean
  setOpen: (open: boolean) => void
}

export const NotificationsDrawerContext =
  createContext<NotificationsDrawerState | null>(null)

/**
 * Abre/fecha o drawer de qualquer lugar (sino do cabeçalho, ação rápida do
 * dashboard). Fora do provider devolve `null`, e o drawer usa estado local.
 */
export function useNotificationsDrawer(): NotificationsDrawerState | null {
  return useContext(NotificationsDrawerContext)
}
