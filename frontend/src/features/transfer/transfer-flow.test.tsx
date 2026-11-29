import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { http, HttpResponse } from 'msw'
import { MemoryRouter, useLocation } from 'react-router-dom'
import { beforeEach, describe, expect, it } from 'vitest'
import { AppProviders } from '@/app/providers'
import { AppRoutes } from '@/app/router'
import type { TransactionItem } from '@/features/dashboard/api'
import { getApiBaseUrl } from '@/shared/api/http-client'
import { createAppQueryClient } from '@/shared/api/query-client'
import { clearToken, getToken, setToken } from '@/shared/api/token-storage'
import { mswServer } from '@/test/msw'

const API_URL = getApiBaseUrl()
const ANA = {
  id: 1,
  name: 'Ana Souza',
  email: 'ana@dudupay.test',
  document: '52998224725',
  type: 'common',
}
const BRUNO = {
  id: 2,
  name: 'Bruno Lima',
  type: 'common',
  search: 'bruno@dudupay.test',
}
const PADARIA = {
  id: 4,
  name: 'Padaria do Zé',
  type: 'merchant',
  search: '11222333000181',
}
const normalizer = (text: string) => text.replace(/\u00a0/g, ' ').trim()

function RouteProbe() {
  const { pathname, state } = useLocation()
  return (
    <p data-testid="route">
      {pathname}|{(state as { from?: string } | null)?.from ?? ''}
    </p>
  )
}

function renderAt(path: string) {
  const queryClient = createAppQueryClient({ retry: false })
  return render(
    <AppProviders queryClient={queryClient}>
      <MemoryRouter initialEntries={[path]}>
        <AppRoutes />
        <RouteProbe />
      </MemoryRouter>
    </AppProviders>,
  )
}

async function fillAndReview(
  user: ReturnType<typeof userEvent.setup>,
  search: string,
  name: string,
) {
  await user.type(
    await screen.findByLabelText('E-mail, CPF ou CNPJ do destinatário'),
    search,
  )
  await user.click(screen.getByRole('button', { name: 'Buscar destinatário' }))
  await screen.findByText(name)
  await user.type(screen.getByLabelText('Valor (R$)'), '10,50')
  await user.click(
    screen.getByRole('button', { name: 'Revisar transferência' }),
  )
  await screen.findByRole('heading', { name: 'Revisar transferência' })
}

describe('fluxo integrado de transferência', () => {
  beforeEach(() => {
    setToken('mock-token-1')
    mswServer.use(
      http.get(`${API_URL}/users/me`, () => HttpResponse.json(ANA)),
      http.get(`${API_URL}/notifications`, () => HttpResponse.json([])),
    )
  })

  it.each([BRUNO, PADARIA])(
    'transfere para $type e retorna ao dashboard com saldo, resumo e extrato atualizados',
    async (recipient) => {
      const user = userEvent.setup()
      let transferred = false
      const reads = { wallet: 0, summary: 0, transactions: 0 }
      mswServer.use(
        http.get(`${API_URL}/wallets/me`, () => {
          reads.wallet++
          return HttpResponse.json({
            userId: 1,
            balance: transferred ? 1489.5 : 1500,
          })
        }),
        http.get(`${API_URL}/transactions/me/summary`, () => {
          reads.summary++
          return HttpResponse.json({
            month: '2026-11',
            sent: transferred ? 46.4 : 35.9,
            received: 320,
          })
        }),
        http.get(`${API_URL}/transactions/me`, ({ request }) => {
          reads.transactions++
          expect(new URL(request.url).searchParams.get('limit')).toBe('5')
          const items: TransactionItem[] = transferred
            ? [
                {
                  id: 9,
                  kind: 'sent',
                  value: 10.5,
                  counterparty: recipient,
                  createdAt: '2026-11-28T12:00:00.000Z',
                },
              ]
            : []
          return HttpResponse.json(items)
        }),
        http.get(`${API_URL}/users`, ({ request }) => {
          expect(new URL(request.url).searchParams.get('search')).toBe(
            recipient.search,
          )
          return HttpResponse.json([
            { id: recipient.id, name: recipient.name, type: recipient.type },
          ])
        }),
        http.post(`${API_URL}/transfer`, async ({ request }) => {
          expect(await request.json()).toEqual({
            payer: 1,
            payee: recipient.id,
            value: 10.5,
          })
          transferred = true
          return HttpResponse.json(
            {
              id: 9,
              payer: 1,
              payee: recipient.id,
              value: 10.5,
              createdAt: '2026-11-28T12:00:00.000Z',
            },
            { status: 201 },
          )
        }),
      )
      renderAt('/')
      expect(
        await screen.findByText('R$ 1.500,00', { normalizer }),
      ).toBeInTheDocument()
      await user.click(
        within(
          screen.getByRole('navigation', { name: 'Ações rápidas' }),
        ).getByRole('link', { name: 'Transferir' }),
      )
      await fillAndReview(user, recipient.search, recipient.name)
      await user.click(
        screen.getByRole('button', { name: 'Confirmar transferência' }),
      )
      await screen.findByRole('heading', { name: 'Transferência realizada!' })
      await user.click(screen.getByRole('link', { name: 'Ver dashboard' }))
      expect(
        await screen.findByText('R$ 1.489,50', { normalizer }),
      ).toBeInTheDocument()
      const summary = screen.getByRole('region', { name: /^Resumo de / })
      expect(
        within(summary).getByText('− R$ 46,40', { normalizer }),
      ).toBeInTheDocument()
      expect(
        within(summary).getByText('+ R$ 320,00', { normalizer }),
      ).toBeInTheDocument()
      const list = screen.getByRole('region', { name: 'Últimas movimentações' })
      const sent = within(list).getByRole('listitem', { name: recipient.name })
      expect(within(sent).getByText('Enviado')).toBeInTheDocument()
      expect(
        within(sent).getByText('− R$ 10,50', { normalizer }),
      ).toBeInTheDocument()
      expect(reads.wallet).toBeGreaterThanOrEqual(2)
      expect(reads.summary).toBeGreaterThanOrEqual(2)
      expect(reads.transactions).toBeGreaterThanOrEqual(2)
    },
  )

  it('preserva os dados do dashboard quando o autorizador nega a transferência', async () => {
    const user = userEvent.setup()
    let walletReads = 0
    mswServer.use(
      http.get(`${API_URL}/wallets/me`, () => {
        walletReads++
        return HttpResponse.json({ userId: 1, balance: 1500 })
      }),
      http.get(`${API_URL}/transactions/me/summary`, () =>
        HttpResponse.json({ month: '2026-11', sent: 0, received: 0 }),
      ),
      http.get(`${API_URL}/transactions/me`, () => HttpResponse.json([])),
      http.get(`${API_URL}/users`, () => HttpResponse.json([BRUNO])),
      http.post(`${API_URL}/transfer`, () =>
        HttpResponse.json(
          { status: 403, code: 'transfer_denied', detail: 'Negada' },
          { status: 403 },
        ),
      ),
    )
    renderAt('/')
    await screen.findByText('R$ 1.500,00', { normalizer })
    await user.click(
      within(
        screen.getByRole('navigation', { name: 'Ações rápidas' }),
      ).getByRole('link', { name: 'Transferir' }),
    )
    await fillAndReview(user, BRUNO.search, BRUNO.name)
    await user.click(
      screen.getByRole('button', { name: 'Confirmar transferência' }),
    )
    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Transferência negada pelo autorizador.',
    )
    await user.click(screen.getByRole('link', { name: 'Cancelar' }))
    expect(
      await screen.findByText('R$ 1.500,00', { normalizer }),
    ).toBeInTheDocument()
    expect(
      screen.getByText('Nenhuma movimentação registrada até o momento.'),
    ).toBeInTheDocument()
    expect(walletReads).toBe(1)
  })

  it('exige login e preserva /transferir como destino de retorno', async () => {
    clearToken()
    renderAt('/transferir')
    await screen.findByRole('heading', { name: 'Entrar' })
    expect(screen.getByTestId('route')).toHaveTextContent('/login|/transferir')
    expect(screen.queryByLabelText('Valor (R$)')).not.toBeInTheDocument()
  })

  it.each(['network', 'server'])(
    'consulta dados atualizados ao voltar ao dashboard após resultado incerto por falha %s',
    async (mode) => {
      const user = userEvent.setup()
      let transferred = false
      let requests = 0
      mswServer.use(
        http.get(`${API_URL}/wallets/me`, () =>
          HttpResponse.json({
            userId: 1,
            balance: transferred ? 1489.5 : 1500,
          }),
        ),
        http.get(`${API_URL}/transactions/me/summary`, () =>
          HttpResponse.json({
            month: '2026-11',
            sent: transferred ? 10.5 : 0,
            received: 0,
          }),
        ),
        http.get(`${API_URL}/transactions/me`, () =>
          HttpResponse.json(
            transferred
              ? [
                  {
                    id: 9,
                    kind: 'sent',
                    value: 10.5,
                    counterparty: BRUNO,
                    createdAt: '2026-11-28T12:00:00.000Z',
                  },
                ]
              : [],
          ),
        ),
        http.get(`${API_URL}/users`, () => HttpResponse.json([BRUNO])),
        http.post(`${API_URL}/transfer`, () => {
          requests++
          transferred = true
          return mode === 'network'
            ? HttpResponse.error()
            : new HttpResponse(null, { status: 500 })
        }),
      )
      renderAt('/')
      await screen.findByText('R$ 1.500,00', { normalizer })
      await user.click(
        within(
          screen.getByRole('navigation', { name: 'Ações rápidas' }),
        ).getByRole('link', { name: 'Transferir' }),
      )
      await fillAndReview(user, BRUNO.search, BRUNO.name)
      await user.click(
        screen.getByRole('button', { name: 'Confirmar transferência' }),
      )
      expect(await screen.findByRole('alert')).toHaveTextContent(
        'Consulte o extrato antes de tentar novamente.',
      )
      await user.click(screen.getByRole('link', { name: 'Cancelar' }))
      expect(
        await screen.findByText('R$ 1.489,50', { normalizer }),
      ).toBeInTheDocument()
      expect(
        screen.getByRole('listitem', { name: BRUNO.name }),
      ).toHaveTextContent('Enviado')
      expect(requests).toBe(1)
    },
  )

  it('bloqueia acesso do lojista e mantém o aviso no dashboard', async () => {
    setToken('mock-token-4')
    mswServer.use(
      http.get(`${API_URL}/users/me`, () =>
        HttpResponse.json({
          ...ANA,
          id: 4,
          name: PADARIA.name,
          type: 'merchant',
        }),
      ),
      http.get(`${API_URL}/wallets/me`, () =>
        HttpResponse.json({ userId: 4, balance: 3500 }),
      ),
      http.get(`${API_URL}/transactions/me/summary`, () =>
        HttpResponse.json({ month: '2026-11', sent: 0, received: 0 }),
      ),
      http.get(`${API_URL}/transactions/me`, () => HttpResponse.json([])),
    )
    renderAt('/transferir')
    expect(
      await screen.findByText('Lojistas só podem receber transferências.'),
    ).toBeInTheDocument()
    expect(screen.getByTestId('route')).toHaveTextContent('/|')
    expect(screen.queryByLabelText('Valor (R$)')).not.toBeInTheDocument()
  })

  it.each(['search', 'transfer'])(
    'expira a sessão e volta ao login ao receber 401 durante %s',
    async (mode) => {
      const user = userEvent.setup()
      const unauthorized = () =>
        HttpResponse.json(
          { status: 401, code: 'unauthorized', detail: 'Sessão expirada.' },
          { status: 401 },
        )
      mswServer.use(
        http.get(`${API_URL}/users`, () =>
          mode === 'search' ? unauthorized() : HttpResponse.json([BRUNO]),
        ),
        http.post(`${API_URL}/transfer`, unauthorized),
      )
      renderAt('/transferir')
      if (mode === 'transfer') {
        await fillAndReview(user, BRUNO.search, BRUNO.name)
        await user.click(
          screen.getByRole('button', { name: 'Confirmar transferência' }),
        )
      } else {
        await user.type(
          await screen.findByLabelText('E-mail, CPF ou CNPJ do destinatário'),
          BRUNO.search,
        )
        await user.click(
          screen.getByRole('button', { name: 'Buscar destinatário' }),
        )
      }
      await screen.findByRole('heading', { name: 'Entrar' })
      expect(getToken()).toBeNull()
      expect(screen.getByTestId('route')).toHaveTextContent(
        '/login|/transferir',
      )
      expect(
        screen.queryByRole('button', { name: 'Confirmar transferência' }),
      ).not.toBeInTheDocument()
    },
  )
})
