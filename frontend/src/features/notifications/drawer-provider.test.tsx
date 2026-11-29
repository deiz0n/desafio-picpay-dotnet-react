import { act, render, screen, waitFor } from '@testing-library/react'
import { http, HttpResponse } from 'msw'
import { useEffect } from 'react'
import { describe, expect, it } from 'vitest'
import { AppProviders } from '@/app/providers'
import { useAuth } from '@/features/auth/auth-context'
import type { AuthContextValue, AuthUser } from '@/features/auth/types'
import { getApiBaseUrl } from '@/shared/api/http-client'
import { createAppQueryClient } from '@/shared/api/query-client'
import { setToken } from '@/shared/api/token-storage'
import { mswServer } from '@/test/msw'
import {
  useNotificationsDrawer,
  type NotificationsDrawerState,
} from './drawer-context'
import { NotificationsDrawer } from './notifications-drawer'

const API_URL = getApiBaseUrl()

const ANA: AuthUser = {
  id: 1,
  name: 'Ana Souza',
  email: 'ana@dudupay.test',
  document: '52998224725',
  type: 'common',
}

interface Handles {
  auth: AuthContextValue
  drawer: NotificationsDrawerState | null
}

// Expõe a sessão e o drawer para o teste agir direto: com o drawer (modal)
// aberto, o Radix bloqueia cliques no resto da página.
function Harness({ expose }: { expose: (handles: Handles) => void }) {
  const auth = useAuth()
  const drawer = useNotificationsDrawer()
  useEffect(() => {
    expose({ auth, drawer })
  })
  // Igual ao cabeçalho: o drawer só existe com sessão.
  return auth.status === 'authenticated' ? <NotificationsDrawer /> : null
}

describe('NotificationsDrawerProvider', () => {
  it('fecha o drawer quando a sessão termina: o próximo login não o reabre sozinho', async () => {
    setToken('mock-token-1')
    mswServer.use(
      http.get(`${API_URL}/users/me`, () => HttpResponse.json(ANA)),
      http.get(`${API_URL}/notifications`, () => HttpResponse.json([])),
    )
    let handles: Handles | undefined
    render(
      <AppProviders queryClient={createAppQueryClient({ retry: false })}>
        <Harness
          expose={(next) => {
            handles = next
          }}
        />
      </AppProviders>,
    )
    await screen.findByRole('button', { name: 'Notificações' })

    act(() => handles?.drawer?.setOpen(true))
    expect(
      await screen.findByRole('dialog', { name: 'Notificações' }),
    ).toBeInTheDocument()

    act(() => handles?.auth.logout())
    await waitFor(() => {
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    })

    act(() => handles?.auth.setSession('mock-token-1', ANA))

    await screen.findByRole('button', { name: 'Notificações' })
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    expect(handles?.drawer?.open).toBe(false)
  })
})
