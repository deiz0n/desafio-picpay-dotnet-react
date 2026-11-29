import { NavLink } from 'react-router-dom'
import { useAuth } from '@/features/auth/auth-context'
import { cn } from '@/lib/utils'
import { getNavItems } from './nav-items'

/**
 * Navegação do celular: fixa no rodapé, ao alcance do polegar. Some a partir
 * de `md`, quando a navegação volta para o cabeçalho.
 */
export function BottomNav() {
  const { status, user } = useAuth()
  if (status !== 'authenticated' || !user) return null

  return (
    <nav
      aria-label="Navegação inferior"
      className="fixed inset-x-0 bottom-0 z-40 border-t border-border bg-background/90 pb-[env(safe-area-inset-bottom)] backdrop-blur-md md:hidden"
    >
      <ul className="mx-auto flex max-w-md items-stretch justify-around">
        {getNavItems(user.type).map(({ to, label, icon: Icon, end }) => (
          <li key={to} className="flex-1">
            <NavLink
              to={to}
              end={end}
              className={({ isActive }) =>
                cn(
                  'flex flex-col items-center gap-1 py-2.5 text-xs font-medium transition-colors',
                  isActive
                    ? 'text-brand'
                    : 'text-muted-foreground hover:text-foreground',
                )
              }
            >
              <Icon className="size-5" aria-hidden="true" />
              {label}
            </NavLink>
          </li>
        ))}
      </ul>
    </nav>
  )
}
