import { QueryClientProvider } from '@tanstack/react-query'
import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { http, HttpResponse } from 'msw'
import { describe, expect, it, vi } from 'vitest'
import { getApiBaseUrl, httpClient } from '@/shared/api/http-client'
import { createAppQueryClient } from '@/shared/api/query-client'
import { getToken, setToken } from '@/shared/api/token-storage'
import { mswServer } from '@/test/msw'
import { useAuth } from './auth-context'
import { AuthProvider } from './auth-provider'

const API_URL = getApiBaseUrl()

const ANA_USER = {
  id: 1,
  name: 'Ana Souza',
  email: 'ana@dudupay.test',
  document: '52998224725',
  type: 'common' as const,
}

function AuthConsumer() {
  const { status, user, token, setSession, logout } = useAuth()
  return (
    <div>
      <p data-testid="status">{status}</p>
      <p data-testid="user">{user ? user.name : 'nenhum'}</p>
      <p data-testid="token">{token ?? 'sem-token'}</p>
      <button
        type="button"
        onClick={() => setSession('mock-token-1', ANA_USER)}
      >
        Entrar
      </button>
      <button type="button" onClick={() => logout()}>
        Sair
      </button>
      <button
        type="button"
        onClick={() => {
          void httpClient.get('/wallets/me').catch(() => {})
        }}
      >
        Chamar API
      </button>
    </div>
  )
}

function renderWithProviders() {
  const queryClient = createAppQueryClient({ retry: false })
  return {
    queryClient,
    ...render(
      <QueryClientProvider client={queryClient}>
        <AuthProvider>
          <AuthConsumer />
        </AuthProvider>
      </QueryClientProvider>,
    ),
  }
}

describe('AuthProvider', () => {
  it('carrega o usuário via GET /users/me quando existe token salvo no localStorage', async () => {
    setToken('mock-token-1')
    mswServer.use(
      http.get(`${API_URL}/users/me`, () => HttpResponse.json(ANA_USER)),
    )

    renderWithProviders()

    expect(screen.getByTestId('status')).toHaveTextContent('loading')
    await waitFor(() => {
      expect(screen.getByTestId('status')).toHaveTextContent('authenticated')
    })
    expect(screen.getByTestId('user')).toHaveTextContent('Ana Souza')
    expect(screen.getByTestId('token')).toHaveTextContent('mock-token-1')
  })

  it('limpa o token e encerra a sessão quando GET /users/me responde 401', async () => {
    setToken('mock-token-invalido')
    mswServer.use(
      http.get(`${API_URL}/users/me`, () =>
        HttpResponse.json(
          {
            type: 'https://dudupay.local/errors/unauthorized',
            title: 'Não autenticado',
            status: 401,
            detail: 'Token inválido.',
            code: 'unauthorized',
          },
          {
            status: 401,
            headers: { 'Content-Type': 'application/problem+json' },
          },
        ),
      ),
    )

    renderWithProviders()

    await waitFor(() => {
      expect(screen.getByTestId('status')).toHaveTextContent('unauthenticated')
    })
    expect(screen.getByTestId('user')).toHaveTextContent('nenhum')
    expect(getToken()).toBeNull()
  })

  it('setSession grava o token e o usuário; logout limpa token, usuário e cache do QueryClient', async () => {
    const user = userEvent.setup()
    const { queryClient } = renderWithProviders()

    expect(screen.getByTestId('status')).toHaveTextContent('unauthenticated')

    await user.click(screen.getByRole('button', { name: 'Entrar' }))
    expect(screen.getByTestId('status')).toHaveTextContent('authenticated')
    expect(screen.getByTestId('user')).toHaveTextContent('Ana Souza')
    expect(getToken()).toBe('mock-token-1')

    queryClient.setQueryData(['wallets', 'me'], { userId: 1, balance: 1500 })
    expect(queryClient.getQueryData(['wallets', 'me'])).toBeDefined()

    await user.click(screen.getByRole('button', { name: 'Sair' }))
    expect(screen.getByTestId('status')).toHaveTextContent('unauthenticated')
    expect(screen.getByTestId('user')).toHaveTextContent('nenhum')
    expect(getToken()).toBeNull()
    expect(queryClient.getQueryData(['wallets', 'me'])).toBeUndefined()
  })

  it('derruba a sessão automaticamente quando qualquer requisição autenticada recebe 401', async () => {
    const user = userEvent.setup()
    mswServer.use(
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

    renderWithProviders()

    await user.click(screen.getByRole('button', { name: 'Entrar' }))
    expect(screen.getByTestId('status')).toHaveTextContent('authenticated')

    await user.click(screen.getByRole('button', { name: 'Chamar API' }))
    await waitFor(() => {
      expect(screen.getByTestId('status')).toHaveTextContent('unauthenticated')
    })
    expect(getToken()).toBeNull()
  })

  it('useAuth lança erro claro fora do AuthProvider', () => {
    const spy = vi.spyOn(console, 'error').mockImplementation(() => {})
    expect(() => render(<AuthConsumer />)).toThrow(
      'useAuth deve ser usado dentro de AuthProvider',
    )
    spy.mockRestore()
  })
})
