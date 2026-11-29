import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { http, HttpResponse } from 'msw'
import { MemoryRouter } from 'react-router-dom'
import { describe, expect, it } from 'vitest'
import { AppProviders } from '@/app/providers'
import { getApiBaseUrl } from '@/shared/api/http-client'
import { createAppQueryClient } from '@/shared/api/query-client'
import { getToken, setToken } from '@/shared/api/token-storage'
import { mswServer } from '@/test/msw'
import { AppHeader } from './app-header'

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

function renderHeader(initialPath = '/') {
  const queryClient = createAppQueryClient({ retry: false })
  return render(
    <AppProviders queryClient={queryClient}>
      <MemoryRouter initialEntries={[initialPath]}>
        <AppHeader />
      </MemoryRouter>
    </AppProviders>,
  )
}

describe('AppHeader', () => {
  it('exibe apenas marca e ThemeToggle quando deslogado; quando logado comum mostra Início, Transferir, Perfil, nome e botão Sair', async () => {
    const { unmount } = renderHeader('/login')

    expect(
      screen.getByRole('heading', { name: 'DuduPay', level: 1 }),
    ).toBeInTheDocument()
    expect(
      screen.getByRole('button', { name: /Ativar tema (claro|escuro)/ }),
    ).toBeInTheDocument()
    expect(
      screen.queryByRole('navigation', { name: 'Principal' }),
    ).not.toBeInTheDocument()
    expect(
      screen.queryByRole('button', { name: 'Sair' }),
    ).not.toBeInTheDocument()
    expect(
      screen.queryByRole('button', { name: /^Notificações/ }),
    ).not.toBeInTheDocument()

    unmount()

    setToken('mock-token-1')
    mswServer.use(
      http.get(`${API_URL}/users/me`, () => HttpResponse.json(COMMON_USER)),
      http.get(`${API_URL}/notifications`, () => HttpResponse.json([])),
    )

    renderHeader('/')

    const nav = await screen.findByRole('navigation', { name: 'Principal' })
    expect(nav).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Início' })).toHaveAttribute(
      'href',
      '/',
    )
    expect(screen.getByRole('link', { name: 'Transferir' })).toHaveAttribute(
      'href',
      '/transferir',
    )
    expect(screen.getByRole('link', { name: 'Perfil' })).toHaveAttribute(
      'href',
      '/perfil',
    )
    expect(screen.getByText('Ana Souza')).toBeInTheDocument()
    expect(screen.queryByText('Lojista')).not.toBeInTheDocument()
    expect(
      screen.getByRole('button', { name: /^Notificações/ }),
    ).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Sair' })).toBeInTheDocument()
  })

  it('oculta link Transferir e exibe selo Lojista quando o usuário logado é merchant, e encerra a sessão ao clicar em Sair', async () => {
    const user = userEvent.setup()
    setToken('mock-token-4')
    mswServer.use(
      http.get(`${API_URL}/users/me`, () => HttpResponse.json(MERCHANT_USER)),
      http.get(`${API_URL}/notifications`, () => HttpResponse.json([])),
    )

    renderHeader('/')

    await screen.findByRole('navigation', { name: 'Principal' })
    expect(screen.getByText('Padaria do Zé')).toBeInTheDocument()
    expect(screen.getByText('Lojista')).toBeInTheDocument()
    expect(
      screen.getByRole('button', { name: /^Notificações/ }),
    ).toBeInTheDocument()
    expect(
      screen.queryByRole('link', { name: 'Transferir' }),
    ).not.toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'Sair' }))

    await waitFor(() => {
      expect(getToken()).toBeNull()
    })
    expect(
      screen.queryByRole('navigation', { name: 'Principal' }),
    ).not.toBeInTheDocument()
  })
})
