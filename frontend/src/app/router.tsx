import { useState } from 'react'
import {
  Navigate,
  Outlet,
  Route,
  Routes,
  useLocation,
  useNavigate,
} from 'react-router-dom'
import { AppHeader } from '@/app/app-header'
import { LoginPage } from '@/features/auth/login-page'
import { RegisterPage } from '@/features/auth/register-page'
import {
  RequireAuth,
  RequireCommonUser,
  RequireGuest,
} from '@/features/auth/route-guards'
import { WelcomeBonusDialog } from '@/features/auth/welcome-bonus-dialog'
import { DashboardPage } from '@/features/dashboard/dashboard-page'
import { TransferPage } from '@/features/transfer/transfer-page'

interface HomeLocationState {
  notice?: string
  showWelcomeBonus?: boolean
}

function AppShell() {
  return (
    <div className="min-h-svh">
      <AppHeader />
      <main className="mx-auto max-w-3xl px-4 py-6">
        <Outlet />
      </main>
    </div>
  )
}

function HomePage() {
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
      <DashboardPage />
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
          <Route path="/" element={<HomePage />} />
          <Route path="/perfil" element={<PlaceholderPage title="Perfil" />} />
          <Route element={<RequireCommonUser />}>
            <Route path="/transferir" element={<TransferPage />} />
          </Route>
        </Route>

        <Route path="*" element={<Navigate to="/" replace />} />
      </Route>
    </Routes>
  )
}
