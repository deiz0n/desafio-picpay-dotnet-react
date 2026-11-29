import { Wallet } from 'lucide-react'
import { Link, NavLink } from 'react-router-dom'
import { ThemeToggle } from '@/components/theme/theme-toggle'
import { useAuth } from '@/features/auth/auth-context'
import { NotificationsDrawer } from '@/features/notifications/notifications-drawer'
import { cn } from '@/lib/utils'
import { getNavItems } from './nav-items'
import { UserMenu } from './user-menu'

function navLinkClassName({ isActive }: { isActive: boolean }) {
  return cn(
    'flex items-center gap-2 rounded-lg px-3 py-2 text-sm font-medium transition-colors',
    isActive
      ? 'bg-primary/10 text-brand'
      : 'text-muted-foreground hover:bg-muted hover:text-foreground',
  )
}

function Brand() {
  return (
    <span className="flex items-center gap-2">
      <span
        aria-hidden="true"
        className="grid size-8 place-items-center rounded-lg bg-linear-to-br from-hero-from to-hero-to text-hero-foreground"
      >
        <Wallet className="size-4" />
      </span>
      DuduPay
    </span>
  )
}

export function AppHeader() {
  const { status, user, logout } = useAuth()
  const isAuthenticated = status === 'authenticated' && user !== null

  return (
    <header className="sticky top-0 z-40 border-b border-border/60 bg-background/80 backdrop-blur-md">
      <div className="mx-auto flex max-w-5xl items-center justify-between gap-3 px-4 py-3">
        <div className="flex items-center gap-8">
          <h1 className="text-lg font-semibold tracking-tight text-brand">
            {isAuthenticated ? (
              <Link to="/">
                <Brand />
              </Link>
            ) : (
              <Brand />
            )}
          </h1>

          {isAuthenticated ? (
            <nav aria-label="Principal" className="hidden md:block">
              <ul className="flex items-center gap-1">
                {getNavItems(user.type).map(
                  ({ to, label, icon: Icon, end }) => (
                    <li key={to}>
                      <NavLink to={to} end={end} className={navLinkClassName}>
                        <Icon className="size-4" aria-hidden="true" />
                        {label}
                      </NavLink>
                    </li>
                  ),
                )}
              </ul>
            </nav>
          ) : null}
        </div>

        <div className="flex items-center gap-1.5">
          {isAuthenticated ? <NotificationsDrawer /> : null}
          <ThemeToggle />
          {isAuthenticated ? <UserMenu user={user} onLogout={logout} /> : null}
        </div>
      </div>
    </header>
  )
}
