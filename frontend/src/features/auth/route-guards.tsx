import { Navigate, Outlet, useLocation } from 'react-router-dom'
import { useAuth } from './auth-context'

export const MERCHANT_TRANSFER_NOTICE =
  'Lojistas só podem receber transferências.'

function SessionLoading() {
  return (
    <p role="status" className="py-8 text-sm text-muted-foreground">
      Carregando sessão…
    </p>
  )
}

export function RequireAuth() {
  const { status } = useAuth()
  const location = useLocation()

  if (status === 'loading') {
    return <SessionLoading />
  }

  if (status === 'unauthenticated') {
    const from = `${location.pathname}${location.search}`
    return <Navigate to="/login" replace state={{ from }} />
  }

  return <Outlet />
}

export function RequireGuest() {
  const { status } = useAuth()
  const location = useLocation()

  if (status === 'loading') {
    return <SessionLoading />
  }

  if (status === 'authenticated') {
    const state = location.state as {
      from?: string
      showWelcomeBonus?: boolean
    } | null
    if (state?.showWelcomeBonus) {
      return <Navigate to="/" replace state={{ showWelcomeBonus: true }} />
    }
    if (
      state?.from &&
      state.from.startsWith('/') &&
      !state.from.startsWith('//')
    ) {
      return <Navigate to={state.from} replace />
    }
    return <Navigate to="/" replace />
  }

  return <Outlet />
}

export function RequireCommonUser() {
  const { user } = useAuth()

  if (user?.type === 'merchant') {
    return (
      <Navigate to="/" replace state={{ notice: MERCHANT_TRANSFER_NOTICE }} />
    )
  }

  return <Outlet />
}
