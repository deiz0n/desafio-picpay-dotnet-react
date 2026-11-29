import { ArrowLeftRight, House, UserRound, type LucideIcon } from 'lucide-react'
import type { UserType } from '@/features/auth/types'

export interface NavItem {
  to: string
  label: string
  icon: LucideIcon
  /** `end`: só fica ativo na rota exata (senão "/" acenderia em toda página). */
  end?: boolean
}

const ITEMS: readonly (NavItem & { onlyFor?: UserType })[] = [
  { to: '/', label: 'Início', icon: House, end: true },
  {
    to: '/transferir',
    label: 'Transferir',
    icon: ArrowLeftRight,
    onlyFor: 'common',
  },
  { to: '/perfil', label: 'Perfil', icon: UserRound },
]

/** Uma fonte só para o cabeçalho e a barra inferior não divergirem. */
export function getNavItems(userType: UserType): NavItem[] {
  return ITEMS.filter((item) => !item.onlyFor || item.onlyFor === userType)
}
