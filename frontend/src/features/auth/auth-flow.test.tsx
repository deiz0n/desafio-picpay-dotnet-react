import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { http, HttpResponse } from 'msw'
import { MemoryRouter } from 'react-router-dom'
import { beforeEach, describe, expect, it } from 'vitest'
import { dashboardHandlers } from '@/test/dashboard-handlers'
import { AppProviders } from '@/app/providers'
import { AppRoutes } from '@/app/router'
import { getApiBaseUrl } from '@/shared/api/http-client'
import { createAppQueryClient } from '@/shared/api/query-client'
import { setToken } from '@/shared/api/token-storage'
import { mswServer } from '@/test/msw'

const API_URL = getApiBaseUrl()
const SAMPLE_SECRET = `${'k'.repeat(5)}${'7'.repeat(4)}`

const CREATED_USER = {
  id: 6,
  name: 'Helena Costa',
  document: '52998224725',
  email: 'helena@dudupay.test',
  type: 'common' as const,
}

describe('fluxo integrado cadastro -> login -> bônus inicial na página inicial', () => {
  beforeEach(() => mswServer.use(...dashboardHandlers))
  it('cadastra, faz login com e-mail pré-preenchido, exibe o overlay de R$ 1.000,00 na página inicial e fecha ao clicar no botão', async () => {
    const user = userEvent.setup()

    mswServer.use(
      http.post(`${API_URL}/users`, () =>
        HttpResponse.json(CREATED_USER, { status: 201 }),
      ),
      http.post(`${API_URL}/auth/login`, () =>
        HttpResponse.json({
          token: 'mock-token-6',
          user: CREATED_USER,
        }),
      ),
    )

    const queryClient = createAppQueryClient({ retry: false })
    render(
      <AppProviders queryClient={queryClient}>
        <MemoryRouter initialEntries={['/cadastro']}>
          <AppRoutes />
        </MemoryRouter>
      </AppProviders>,
    )

    await user.type(screen.getByLabelText('Nome completo'), 'Helena Costa')
    await user.type(screen.getByLabelText('CPF'), '52998224725')
    await user.type(screen.getByLabelText('E-mail'), 'helena@dudupay.test')
    await user.type(screen.getByLabelText('Senha'), SAMPLE_SECRET)
    await user.type(screen.getByLabelText('Confirmar senha'), SAMPLE_SECRET)
    await user.click(screen.getByRole('button', { name: 'Criar conta' }))

    await waitFor(() => {
      expect(
        screen.getByRole('heading', { name: 'Entrar', level: 2 }),
      ).toBeInTheDocument()
    })
    expect(screen.getByLabelText('E-mail')).toHaveValue('helena@dudupay.test')

    await user.type(screen.getByLabelText('Senha'), SAMPLE_SECRET)
    await user.click(screen.getByRole('button', { name: 'Entrar' }))

    const dialog = await screen.findByRole('dialog', {
      name: /Bônus de boas-vindas/i,
    })
    expect(dialog).toBeInTheDocument()
    expect(dialog).toHaveTextContent(/R\$\s*1\.000,00/)

    await user.click(screen.getByRole('button', { name: /Começar a usar/i }))
    await waitFor(() => {
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    })
    expect(
      await screen.findByText('Crédito de boas-vindas'),
    ).toBeInTheDocument()
  })

  it('permite fechar o overlay do bônus inicial com a tecla Escape e não exibe o overlay em logins normais', async () => {
    const user = userEvent.setup()
    setToken('mock-token-6')
    mswServer.use(
      http.get(`${API_URL}/users/me`, () => HttpResponse.json(CREATED_USER)),
    )

    const queryClient = createAppQueryClient({ retry: false })
    const { unmount } = render(
      <AppProviders queryClient={queryClient}>
        <MemoryRouter
          initialEntries={[
            { pathname: '/', state: { showWelcomeBonus: true } },
          ]}
        >
          <AppRoutes />
        </MemoryRouter>
      </AppProviders>,
    )

    const dialog = await screen.findByRole('dialog', {
      name: /Bônus de boas-vindas/i,
    })
    expect(dialog).toBeInTheDocument()

    await user.keyboard('{Escape}')
    await waitFor(() => {
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    })

    unmount()

    const normalClient = createAppQueryClient({ retry: false })
    render(
      <AppProviders queryClient={normalClient}>
        <MemoryRouter initialEntries={['/']}>
          <AppRoutes />
        </MemoryRouter>
      </AppProviders>,
    )

    await waitFor(() => {
      expect(screen.getByText('Saldo disponível')).toBeInTheDocument()
    })
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  })
})
