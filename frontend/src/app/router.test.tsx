import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { http, HttpResponse } from 'msw'
import { MemoryRouter, useLocation } from 'react-router-dom'
import { beforeEach, describe, expect, it } from 'vitest'
import { dashboardHandlers } from '@/test/dashboard-handlers'
import { getApiBaseUrl, httpClient } from '@/shared/api/http-client'
import { createAppQueryClient } from '@/shared/api/query-client'
import { getToken, setToken } from '@/shared/api/token-storage'
import { mswServer } from '@/test/msw'
import { AppProviders } from './providers'
import { AppRoutes } from './router'

const API_URL = getApiBaseUrl()

const COMMON_USER = {
  id: 1,
  name: 'Ana Souza',
  email: 'ana@dudupay.test',
  document: '52998224725',
  type: 'common' as const,
}

const MERCHANT_USER = {
  id: 4,
  name: 'Padaria do Zé',
  email: 'padaria@dudupay.test',
  document: '11222333000181',
  type: 'merchant' as const,
}

function LocationProbe() {
  const location = useLocation()
  const state = location.state as { from?: string; notice?: string } | null
  return (
    <div data-testid="location-probe">
      <span data-testid="pathname">{location.pathname}</span>
      <span data-testid="state-from">{state?.from ?? ''}</span>
      <span data-testid="state-notice">{state?.notice ?? ''}</span>
    </div>
  )
}

function renderAt(initialEntry: string) {
  const queryClient = createAppQueryClient({ retry: false })
  return render(
    <AppProviders queryClient={queryClient}>
      <MemoryRouter initialEntries={[initialEntry]}>
        <AppRoutes />
        <LocationProbe />
      </MemoryRouter>
    </AppProviders>,
  )
}

describe('router e guardas de rota', () => {
  beforeEach(() => mswServer.use(...dashboardHandlers))
  it('redireciona rota protegida sem sessão para /login preservando a rota de origem', async () => {
    renderAt('/perfil')

    await waitFor(() => {
      expect(screen.getByTestId('pathname')).toHaveTextContent('/login')
    })
    expect(screen.getByTestId('state-from')).toHaveTextContent('/perfil')
    expect(
      screen.getByRole('heading', { name: 'Entrar', level: 2 }),
    ).toBeInTheDocument()
  })

  it('permite acessar rota protegida quando há sessão válida', async () => {
    setToken('mock-token-1')
    mswServer.use(
      http.get(`${API_URL}/users/me`, () => HttpResponse.json(COMMON_USER)),
    )

    renderAt('/perfil')

    await waitFor(() => {
      expect(
        screen.getByRole('heading', { name: 'Perfil', level: 2 }),
      ).toBeInTheDocument()
    })
    expect(screen.getByTestId('pathname')).toHaveTextContent('/perfil')
  })

  it('redireciona /login e /cadastro para / quando o usuário já está autenticado', async () => {
    setToken('mock-token-1')
    mswServer.use(
      http.get(`${API_URL}/users/me`, () => HttpResponse.json(COMMON_USER)),
    )

    const { unmount } = renderAt('/login')

    await waitFor(() => {
      expect(screen.getByTestId('pathname').textContent).toBe('/')
    })

    unmount()

    renderAt('/cadastro')

    await waitFor(() => {
      expect(screen.getByTestId('pathname').textContent).toBe('/')
    })
  })

  it('redireciona lojista de /transferir para / com aviso e permite usuário comum', async () => {
    setToken('mock-token-4')
    mswServer.use(
      http.get(`${API_URL}/users/me`, () => HttpResponse.json(MERCHANT_USER)),
    )

    const { unmount } = renderAt('/transferir')

    await waitFor(() => {
      expect(screen.getByTestId('pathname').textContent).toBe('/')
    })
    expect(screen.getByTestId('state-notice')).toHaveTextContent(
      'Lojistas só podem receber transferências.',
    )
    expect(
      screen.getByText('Lojistas só podem receber transferências.', {
        selector: '[role="status"]',
      }),
    ).toBeInTheDocument()
    expect(
      await screen.findByText('Crédito de boas-vindas'),
    ).toBeInTheDocument()
    expect(
      screen.queryByRole('link', { name: 'Nova transferência' }),
    ).not.toBeInTheDocument()

    unmount()

    setToken('mock-token-1')
    mswServer.use(
      http.get(`${API_URL}/users/me`, () => HttpResponse.json(COMMON_USER)),
    )

    renderAt('/transferir')

    await waitFor(() => {
      expect(
        screen.getByRole('heading', { name: 'Transferir', level: 2 }),
      ).toBeInTheDocument()
    })
    expect(screen.getByTestId('pathname')).toHaveTextContent('/transferir')
  })

  it('redireciona para /login quando uma requisição autenticada retorna 401', async () => {
    const user = userEvent.setup()
    setToken('mock-token-1')
    mswServer.use(
      http.get(`${API_URL}/users/me`, () => HttpResponse.json(COMMON_USER)),
      http.get(`${API_URL}/wallets/me`, () =>
        HttpResponse.json(
          {
            type: 'https://dudupay.local/errors/unauthorized',
            title: 'Não autenticado',
            status: 401,
            detail: 'Sessão expirada.',
            code: 'unauthorized',
          },
          {
            status: 401,
            headers: { 'Content-Type': 'application/problem+json' },
          },
        ),
      ),
    )

    const queryClient = createAppQueryClient({ retry: false })
    render(
      <AppProviders queryClient={queryClient}>
        <MemoryRouter initialEntries={['/perfil']}>
          <AppRoutes />
          <LocationProbe />
          <button
            type="button"
            onClick={() => {
              void httpClient.get('/wallets/me').catch(() => {})
            }}
          >
            Forçar 401
          </button>
        </MemoryRouter>
      </AppProviders>,
    )

    await waitFor(() => {
      expect(screen.getByTestId('pathname')).toHaveTextContent('/perfil')
    })

    await user.click(screen.getByRole('button', { name: 'Forçar 401' }))

    await waitFor(() => {
      expect(screen.getByTestId('pathname')).toHaveTextContent('/login')
    })
    expect(getToken()).toBeNull()
  })
})
