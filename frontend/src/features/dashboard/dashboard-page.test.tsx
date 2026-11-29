import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { delay, http, HttpResponse } from 'msw'
import { MemoryRouter } from 'react-router-dom'
import { describe, expect, it } from 'vitest'
import { AppProviders } from '@/app/providers'
import { getApiBaseUrl } from '@/shared/api/http-client'
import { createAppQueryClient } from '@/shared/api/query-client'
import { setToken } from '@/shared/api/token-storage'
import { mswServer } from '@/test/msw'
import { NotificationsDrawer } from '@/features/notifications/notifications-drawer'
import { DashboardPage } from './dashboard-page'

const API_URL = getApiBaseUrl()
const normalizer = (text: string) => text.replace(/\u00a0/g, ' ').trim()

const ANA_USER = {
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

function renderDashboard(
  initialEntry: string | { pathname: string; state?: unknown } = '/',
) {
  const queryClient = createAppQueryClient({ retry: false })
  return render(
    <AppProviders queryClient={queryClient}>
      <MemoryRouter initialEntries={[initialEntry]}>
        <DashboardPage />
      </MemoryRouter>
    </AppProviders>,
  )
}

describe('DashboardPage', () => {
  it('exibe saldo disponível, resumo do mês (recebido com + e enviado com −) e últimas movimentações incluindo welcome_credit', async () => {
    setToken('mock-token-1')
    mswServer.use(
      http.get(`${API_URL}/users/me`, () => HttpResponse.json(ANA_USER)),
      http.get(`${API_URL}/wallets/me`, () =>
        HttpResponse.json({ userId: 1, balance: 1500.0 }),
      ),
      http.get(`${API_URL}/transactions/me/summary`, () =>
        HttpResponse.json({ month: '2026-11', sent: 35.9, received: 320.0 }),
      ),
      http.get(`${API_URL}/transactions/me`, ({ request }) => {
        const url = new URL(request.url)
        expect(url.searchParams.get('limit')).toBe('5')
        return HttpResponse.json([
          {
            id: 8,
            kind: 'received',
            value: 120.0,
            counterparty: { id: 3, name: 'Carla Dias' },
            createdAt: '2026-11-04T18:45:00.000Z',
          },
          {
            id: 5,
            kind: 'sent',
            value: 35.9,
            counterparty: { id: 4, name: 'Padaria do Zé' },
            createdAt: '2026-11-03T09:15:00.000Z',
          },
          {
            id: 1,
            kind: 'welcome_credit',
            value: 1000.0,
            counterparty: null,
            createdAt: '2026-11-01T10:00:00.000Z',
          },
        ])
      }),
    )

    renderDashboard()

    expect(
      await screen.findByText('R$ 1.500,00', { normalizer }),
    ).toBeInTheDocument()
    const summary = screen.getByRole('region', { name: /novembro de 2026/i })
    expect(
      within(summary).getByText('+ R$ 320,00', { normalizer }),
    ).toBeInTheDocument()
    expect(
      within(summary).getByText('− R$ 35,90', { normalizer }),
    ).toBeInTheDocument()
    expect(within(summary).getByText('Saldo do mês')).toBeInTheDocument()
    expect(
      within(summary).getByText('+ R$ 284,10', { normalizer }),
    ).toBeInTheDocument()
    expect(
      within(summary).getByRole('img', {
        name: 'Recebido 90% e enviado 10% da movimentação do mês',
      }),
    ).toBeInTheDocument()

    const list = screen.getByRole('region', { name: 'Últimas movimentações' })
    // Um cabeçalho por dia (o texto exato depende do fuso: provado em group-by-day.test).
    expect(within(list).getAllByRole('heading', { level: 3 })).toHaveLength(3)
    expect(within(list).getAllByRole('list')).toHaveLength(3)

    // Entrada em cascata (ADR 0021): cada bloco anima com motion-safe e entra
    // um pouco depois do anterior.
    // O card de saldo ocupa a célula inteira: mesma altura que as ações rápidas.
    expect(
      screen.getByRole('region', { name: 'Saldo disponível' }),
    ).toHaveClass('h-full')

    const blocks = [
      screen.getByRole('region', { name: 'Saldo disponível' }),
      screen.getByRole('navigation', { name: 'Ações rápidas' }),
      summary,
      list,
    ].map((element) => element.closest('[data-stagger]'))
    const delays = blocks.map((block) => {
      expect(block).toHaveClass('motion-safe:animate-in')
      return Number.parseInt((block as HTMLElement).style.animationDelay, 10)
    })
    expect(delays).toEqual([...delays].sort((a, b) => a - b))
    expect(new Set(delays).size).toBe(delays.length)

    const rows = within(list).getAllByRole('listitem')
    for (const row of rows) {
      expect(row).toHaveClass('motion-safe:animate-in')
    }
    expect(rows.map((row) => row.style.animationDelay)).toEqual([
      '0ms',
      '60ms',
      '120ms',
    ])

    const receivedItem = within(list).getByRole('listitem', {
      name: /Carla Dias/,
    })
    expect(within(receivedItem).getByText('Recebido')).toBeInTheDocument()
    expect(receivedItem.querySelector('svg')).toHaveAttribute(
      'aria-hidden',
      'true',
    )
    expect(
      within(receivedItem).getByText('+ R$ 120,00', { normalizer }),
    ).toBeInTheDocument()

    const sentItem = within(list).getByRole('listitem', {
      name: /Padaria do Zé/,
    })
    expect(within(sentItem).getByText('Enviado')).toBeInTheDocument()
    expect(sentItem.querySelector('svg')).toHaveAttribute('aria-hidden', 'true')
    expect(
      within(sentItem).getByText('− R$ 35,90', { normalizer }),
    ).toBeInTheDocument()

    const welcomeItem = within(list).getByRole('listitem', {
      name: /Crédito de boas-vindas/,
    })
    expect(within(welcomeItem).getByText('Boas-vindas')).toBeInTheDocument()
    expect(
      within(welcomeItem).getByText('+ R$ 1.000,00', { normalizer }),
    ).toBeInTheDocument()

    const actions = screen.getByRole('navigation', { name: 'Ações rápidas' })
    expect(
      within(actions).getByRole('link', { name: 'Transferir' }),
    ).toHaveAttribute('href', '/transferir')
    expect(
      within(actions).getByRole('link', { name: 'Perfil' }),
    ).toHaveAttribute('href', '/perfil')
    expect(
      within(actions).getByRole('button', { name: 'Notificações' }),
    ).toBeInTheDocument()
  })

  it('permite ocultar e revelar o saldo pelo botão acessível e esconde o atalho Transferir para lojistas', async () => {
    const user = userEvent.setup()
    setToken('mock-token-4')
    mswServer.use(
      http.get(`${API_URL}/users/me`, () => HttpResponse.json(MERCHANT_USER)),
      http.get(`${API_URL}/wallets/me`, () =>
        HttpResponse.json({ userId: 4, balance: 3500.0 }),
      ),
      http.get(`${API_URL}/transactions/me/summary`, () =>
        HttpResponse.json({ month: '2026-11', sent: 0.0, received: 35.9 }),
      ),
      http.get(`${API_URL}/transactions/me`, () => HttpResponse.json([])),
    )

    renderDashboard()

    expect(
      await screen.findByText('R$ 3.500,00', { normalizer }),
    ).toBeInTheDocument()
    const actions = screen.getByRole('navigation', { name: 'Ações rápidas' })
    expect(
      within(actions).queryByRole('link', { name: 'Transferir' }),
    ).not.toBeInTheDocument()
    expect(
      within(actions).getByRole('link', { name: 'Perfil' }),
    ).toBeInTheDocument()

    const balanceCard = screen.getByRole('region', { name: 'Saldo disponível' })
    await user.click(
      within(balanceCard).getByRole('button', { name: 'Ocultar saldo' }),
    )
    expect(
      screen.queryByText('R$ 3.500,00', { normalizer }),
    ).not.toBeInTheDocument()
    expect(within(balanceCard).getByText('••••••')).toBeInTheDocument()
    expect(within(balanceCard).getByText('Saldo oculto')).toBeInTheDocument()
    expect(
      screen.getByRole('img', {
        name: 'Recebido 100% e enviado 0% da movimentação do mês',
      }),
    ).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'Mostrar saldo' }))
    expect(screen.getByText('R$ 3.500,00', { normalizer })).toBeInTheDocument()
  })

  it('a ação rápida Notificações abre o drawer de notificações', async () => {
    const user = userEvent.setup()
    setToken('mock-token-1')
    mswServer.use(
      http.get(`${API_URL}/users/me`, () => HttpResponse.json(ANA_USER)),
      http.get(`${API_URL}/wallets/me`, () =>
        HttpResponse.json({ userId: 1, balance: 10.0 }),
      ),
      http.get(`${API_URL}/transactions/me/summary`, () =>
        HttpResponse.json({ month: '2026-11', sent: 0.0, received: 0.0 }),
      ),
      http.get(`${API_URL}/transactions/me`, () => HttpResponse.json([])),
      http.get(`${API_URL}/notifications`, () => HttpResponse.json([])),
    )
    const queryClient = createAppQueryClient({ retry: false })
    render(
      <AppProviders queryClient={queryClient}>
        <MemoryRouter>
          <NotificationsDrawer />
          <DashboardPage />
        </MemoryRouter>
      </AppProviders>,
    )

    const actions = await screen.findByRole('navigation', {
      name: 'Ações rápidas',
    })
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()

    await user.click(
      within(actions).getByRole('button', { name: 'Notificações' }),
    )

    expect(
      await screen.findByRole('dialog', { name: 'Notificações' }),
    ).toBeInTheDocument()
  })

  it('exibe estado de carregando e estado vazio quando não há movimentações', async () => {
    setToken('mock-token-5')
    mswServer.use(
      http.get(`${API_URL}/users/me`, () => HttpResponse.json(MERCHANT_USER)),
      http.get(`${API_URL}/wallets/me`, async () => {
        await delay(50)
        return HttpResponse.json({ userId: 5, balance: 0.0 })
      }),
      http.get(`${API_URL}/transactions/me/summary`, () =>
        HttpResponse.json({ month: '2026-11', sent: 0.0, received: 0.0 }),
      ),
      http.get(`${API_URL}/transactions/me`, () => HttpResponse.json([])),
    )

    renderDashboard()

    const loading = screen.getByRole('status')
    expect(loading).toHaveTextContent('Carregando dados da conta…')
    // Skeletons no formato dos cards (decorativos: aria-hidden).
    expect(
      loading.querySelectorAll('[data-slot="skeleton"]').length,
    ).toBeGreaterThanOrEqual(3)

    expect(
      await screen.findByText('Nenhuma movimentação registrada até o momento.'),
    ).toBeInTheDocument()
    const summary = screen.getByRole('region', { name: /novembro de 2026/i })
    expect(
      within(summary).getByText('Sem movimentação neste mês.'),
    ).toBeInTheDocument()
    expect(
      within(summary).queryByRole('img', { name: /da movimentação do mês/ }),
    ).not.toBeInTheDocument()
    expect(within(summary).getByText('Saldo do mês')).toBeInTheDocument()
    expect(
      within(summary).getByText('R$ 0,00', { normalizer }),
    ).toBeInTheDocument()
  })

  it('exibe estado de erro com botão Tentar novamente quando a API falha e recarrega com sucesso', async () => {
    const user = userEvent.setup()
    let shouldFail = true

    setToken('mock-token-1')
    mswServer.use(
      http.get(`${API_URL}/users/me`, () => HttpResponse.json(ANA_USER)),
      http.get(`${API_URL}/wallets/me`, () => {
        if (shouldFail) {
          return HttpResponse.json(
            {
              type: 'https://dudupay.local/errors/internal_error',
              title: 'Erro interno',
              status: 500,
              detail: 'Não foi possível consultar a carteira.',
              code: 'internal_error',
            },
            {
              status: 500,
              headers: { 'Content-Type': 'application/problem+json' },
            },
          )
        }
        return HttpResponse.json({ userId: 1, balance: 1500.0 })
      }),
      http.get(`${API_URL}/transactions/me/summary`, () =>
        HttpResponse.json({ month: '2026-11', sent: 0.0, received: 200.0 }),
      ),
      http.get(`${API_URL}/transactions/me`, () => HttpResponse.json([])),
    )

    renderDashboard()

    const alert = await screen.findByRole('alert')
    expect(alert).toHaveTextContent('Não foi possível carregar os dados')

    shouldFail = false
    await user.click(screen.getByRole('button', { name: 'Tentar novamente' }))

    await waitFor(() => {
      expect(
        screen.getByText('R$ 1.500,00', { normalizer }),
      ).toBeInTheDocument()
    })
  })
})
