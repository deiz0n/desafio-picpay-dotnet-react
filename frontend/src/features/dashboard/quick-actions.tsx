import { ArrowLeftRight, Bell, UserRound, type LucideIcon } from 'lucide-react'
import type { ReactNode } from 'react'
import { Link } from 'react-router-dom'
import type { UserType } from '@/features/auth/types'
import { useNotificationsDrawer } from '@/features/notifications/drawer-context'

const ACTION_CLASS =
  'group flex flex-col items-center gap-2 rounded-xl p-2 text-xs font-medium text-foreground outline-none focus-visible:ring-3 focus-visible:ring-ring/50 sm:text-sm'

function ActionIcon({ icon: Icon }: { icon: LucideIcon }) {
  return (
    <span
      aria-hidden="true"
      className="grid size-12 place-items-center rounded-2xl bg-accent text-accent-foreground transition-transform group-hover:-translate-y-0.5 group-active:scale-95"
    >
      <Icon className="size-5" />
    </span>
  )
}

function Item({ children }: { children: ReactNode }) {
  return <li className="flex justify-center">{children}</li>
}

/**
 * Atalhos para as ações que existem de verdade (entrevista do goal 11): sem
 * botões "em breve", que passam desconfiança num app de dinheiro.
 */
export function QuickActions({ userType }: { userType: UserType }) {
  const drawer = useNotificationsDrawer()

  return (
    <nav aria-label="Ações rápidas">
      <ul className="grid grid-cols-3 gap-2">
        {userType === 'common' ? (
          <Item>
            <Link to="/transferir" className={ACTION_CLASS}>
              <ActionIcon icon={ArrowLeftRight} />
              Transferir
            </Link>
          </Item>
        ) : null}
        {drawer ? (
          <Item>
            <button
              type="button"
              onClick={() => drawer.setOpen(true)}
              className={ACTION_CLASS}
            >
              <ActionIcon icon={Bell} />
              Notificações
            </button>
          </Item>
        ) : null}
        <Item>
          <Link to="/perfil" className={ACTION_CLASS}>
            <ActionIcon icon={UserRound} />
            Perfil
          </Link>
        </Item>
      </ul>
    </nav>
  )
}
