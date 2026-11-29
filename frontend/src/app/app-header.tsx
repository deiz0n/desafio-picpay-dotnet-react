import { LogOut } from 'lucide-react'
import { Link, NavLink } from 'react-router-dom'
import { ThemeToggle } from '@/components/theme/theme-toggle'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { useAuth } from '@/features/auth/auth-context'
import { NotificationsDrawer } from '@/features/notifications/notifications-drawer'
import { cn } from '@/lib/utils'

function navLinkClassName({ isActive }: { isActive: boolean }) {
  return cn(
    'rounded-md px-2.5 py-1.5 text-sm font-medium transition-colors',
    isActive
      ? 'bg-primary/10 text-brand'
      : 'text-muted-foreground hover:bg-muted hover:text-foreground',
  )
}

export function AppHeader() {
  const { status, user, logout } = useAuth()
  const isAuthenticated = status === 'authenticated' && user !== null

  return (
    <header className="border-b border-border/60 bg-background/80 backdrop-blur-xs">
      <div className="mx-auto flex max-w-3xl flex-wrap items-center justify-between gap-3 px-4 py-3.5">
        <div className="flex items-center gap-6">
          <h1 className="text-xl font-semibold text-brand">
            {isAuthenticated ? <Link to="/">DuduPay</Link> : 'DuduPay'}
          </h1>

          {isAuthenticated ? (
            <nav aria-label="Principal" className="flex items-center gap-1">
              <NavLink to="/" end className={navLinkClassName}>
                Início
              </NavLink>
              {user.type === 'common' ? (
                <NavLink to="/transferir" className={navLinkClassName}>
                  Transferir
                </NavLink>
              ) : null}
              <NavLink to="/perfil" className={navLinkClassName}>
                Perfil
              </NavLink>
            </nav>
          ) : null}
        </div>

        <div className="flex items-center gap-2">
          {isAuthenticated ? (
            <div className="mr-1 flex items-center gap-2 text-sm">
              <span className="max-w-36 truncate font-medium text-foreground">
                {user.name}
              </span>
              {user.type === 'merchant' ? (
                <Badge variant="secondary">Lojista</Badge>
              ) : null}
            </div>
          ) : null}

          {isAuthenticated ? <NotificationsDrawer /> : null}

          <ThemeToggle />

          {isAuthenticated ? (
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={logout}
              className="gap-1.5 text-muted-foreground hover:text-foreground"
            >
              <LogOut className="size-4" aria-hidden="true" />
              <span>Sair</span>
            </Button>
          ) : null}
        </div>
      </div>
    </header>
  )
}
