import { useState } from 'react'
import {
  Navigate,
  Outlet,
  Route,
  Routes,
  useLocation,
  useNavigate,
} from 'react-router-dom'
import { ThemeToggle } from '@/components/theme/theme-toggle'
import { LoginPage } from '@/features/auth/login-page'
import { RegisterPage } from '@/features/auth/register-page'
import {
  RequireAuth,
  RequireCommonUser,
  RequireGuest,
} from '@/features/auth/route-guards'
import { WelcomeBonusDialog } from '@/features/auth/welcome-bonus-dialog'
import { Showcase } from '@/features/showcase/showcase'

interface HomeLocationState {
  notice?: string
  showWelcomeBonus?: boolean
}

function AppShell() {
  return (
    <div className="min-h-svh">
      <header className="mx-auto flex max-w-3xl items-center justify-between px-4 py-4">
        <h1 className="text-xl font-semibold text-brand">DuduPay</h1>
        <ThemeToggle />
      </header>
      <main className="mx-auto max-w-3xl px-4 pb-8">
        <Outlet />
      </main>
    </div>
  )
}

function DashboardPlaceholder() {
  const location = useLocation()
  const navigate = useNavigate()
  const state = (location.state as HomeLocationState | null) ?? null
  const [bonusOpen, setBonusOpen] = useState<boolean>(
    () => state?.showWelcomeBonus === true,
  )

  const handleBonusOpenChange = (nextOpen: boolean) => {
    setBonusOpen(nextOpen)
    if (!nextOpen && state?.showWelcomeBonus) {
      const nextState = state.notice ? { notice: state.notice } : null
      navigate(location.pathname, { replace: true, state: nextState })
    }
  }

  return (
    <div className="space-y-4">
      <WelcomeBonusDialog
        open={bonusOpen}
        onOpenChange={handleBonusOpenChange}
      />
      {state?.notice ? (
        <p
          role="status"
          className="rounded-lg border border-border bg-card px-4 py-3 text-sm text-foreground"
        >
          {state.notice}
        </p>
      ) : null}
      <Showcase />
    </div>
  )
}

function PlaceholderPage({ title }: { title: string }) {
  return (
    <section className="space-y-2 py-6">
      <h2 className="text-lg font-semibold">{title}</h2>
      <p className="text-sm text-muted-foreground">
        Tela em construção nas próximas fatias.
      </p>
    </section>
  )
}

export function AppRoutes() {
  return (
    <Routes>
      <Route element={<AppShell />}>
        <Route element={<RequireGuest />}>
          <Route path="/login" element={<LoginPage />} />
          <Route path="/cadastro" element={<RegisterPage />} />
        </Route>

        <Route element={<RequireAuth />}>
          <Route path="/" element={<DashboardPlaceholder />} />
          <Route path="/perfil" element={<PlaceholderPage title="Perfil" />} />
          <Route element={<RequireCommonUser />}>
            <Route
              path="/transferir"
              element={<PlaceholderPage title="Transferir" />}
            />
          </Route>
        </Route>

        <Route path="*" element={<Navigate to="/" replace />} />
      </Route>
    </Routes>
  )
}
