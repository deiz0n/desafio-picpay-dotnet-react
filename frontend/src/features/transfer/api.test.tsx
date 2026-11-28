import { act, renderHook, waitFor } from '@testing-library/react'
import { QueryClientProvider } from '@tanstack/react-query'
import { http, HttpResponse } from 'msw'
import type { ReactNode } from 'react'
import { describe, expect, it } from 'vitest'
import { DASHBOARD_QUERY_KEYS } from '@/features/dashboard/api'
import { getApiBaseUrl } from '@/shared/api/http-client'
import { createAppQueryClient } from '@/shared/api/query-client'
import { setToken } from '@/shared/api/token-storage'
import { mswServer } from '@/test/msw'
import {
  createTransfer,
  searchRecipients,
  useRecipientSearch,
  useTransferMutation,
} from './api'

const API_URL = getApiBaseUrl()
const TRANSFER = {
  id: 9,
  value: 10.01,
  payer: 1,
  payee: 2,
  createdAt: '2026-11-28T12:00:00.000Z',
}

describe('API de transferência', () => {
  it('busca destinatário por parâmetro exato normalizado e codificado, com Bearer', async () => {
    setToken('mock-token-1')
    const searches: string[] = []
    mswServer.use(
      http.get(`${API_URL}/users`, ({ request }) => {
        expect(request.headers.get('authorization')).toBe('Bearer mock-token-1')
        searches.push(new URL(request.url).searchParams.get('search') ?? '')
        return HttpResponse.json([
          { id: 2, name: 'Bruno Lima', type: 'common' },
        ])
      }),
    )

    expect(await searchRecipients(' BRUNO+CONTA@DUDUPAY.TEST ')).toEqual([
      { id: 2, name: 'Bruno Lima', type: 'common' },
    ])
    await searchRecipients('111.444.777-35')
    expect(searches).toEqual(['bruno+conta@dudupay.test', '11144477735'])
  })

  it('envia centavos em reais somente na borda e preserva payer e payee', async () => {
    setToken('mock-token-1')
    mswServer.use(
      http.post(`${API_URL}/transfer`, async ({ request }) => {
        expect(request.headers.get('authorization')).toBe('Bearer mock-token-1')
        expect(await request.json()).toEqual({
          value: 10.01,
          payer: 1,
          payee: 2,
        })
        return HttpResponse.json(TRANSFER, { status: 201 })
      }),
    )
    expect(
      await createTransfer({ amountCents: 1001, payer: 1, payee: 2 }),
    ).toEqual(TRANSFER)
  })

  it('propaga cancelamento da busca para o cliente HTTP', async () => {
    mswServer.use(http.get(`${API_URL}/users`, () => HttpResponse.json([])))
    const controller = new AbortController()
    controller.abort()
    await expect(
      searchRecipients('bruno@dudupay.test', controller.signal),
    ).rejects.toMatchObject({ name: 'AbortError' })
  })

  it('só consulta após busca explícita e aceita uma lista vazia', async () => {
    const queryClient = createAppQueryClient({ retry: false })
    let requests = 0
    mswServer.use(
      http.get(`${API_URL}/users`, () => {
        requests++
        return HttpResponse.json([])
      }),
    )
    const { result, rerender, unmount } = renderHook(
      ({ search }: { search: string | null }) => useRecipientSearch(search),
      {
        initialProps: { search: null } as { search: string | null },
        wrapper: ({ children }: { children: ReactNode }) => (
          <QueryClientProvider client={queryClient}>
            {children}
          </QueryClientProvider>
        ),
      },
    )
    expect(result.current.fetchStatus).toBe('idle')
    expect(requests).toBe(0)
    rerender({ search: 'bruno@dudupay.test' })
    await waitFor(() => expect(result.current.isSuccess).toBe(true))
    expect(result.current.data).toEqual([])
    expect(requests).toBe(1)
    unmount()
    queryClient.clear()
  })

  it.each([0, -1, 10.01, Number.POSITIVE_INFINITY, 1_000_000_000_000_000])(
    'rejeita centavos inválidos antes de enviar: %s',
    async (amountCents) => {
      await expect(
        createTransfer({ amountCents, payer: 1, payee: 2 }),
      ).rejects.toThrow()
    },
  )

  it('invalida saldo, resumo e todas as listas após sucesso, preservando outras consultas', async () => {
    const queryClient = createAppQueryClient({ retry: false })
    const keys = [
      DASHBOARD_QUERY_KEYS.wallet,
      DASHBOARD_QUERY_KEYS.summary,
      DASHBOARD_QUERY_KEYS.recentTransactions(5),
      DASHBOARD_QUERY_KEYS.recentTransactions(20),
    ]
    keys.forEach((key) => queryClient.setQueryData(key, {}))
    queryClient.setQueryData(['auth', 'me'], {})
    mswServer.use(
      http.post(`${API_URL}/transfer`, () =>
        HttpResponse.json(TRANSFER, { status: 201 }),
      ),
    )
    const { result, unmount } = renderHook(() => useTransferMutation(), {
      wrapper: ({ children }: { children: ReactNode }) => (
        <QueryClientProvider client={queryClient}>
          {children}
        </QueryClientProvider>
      ),
    })
    await act(async () => {
      await result.current.mutateAsync({
        amountCents: 1001,
        payer: 1,
        payee: 2,
      })
    })
    keys.forEach((key) =>
      expect(queryClient.getQueryState(key)?.isInvalidated).toBe(true),
    )
    expect(queryClient.getQueryState(['auth', 'me'])?.isInvalidated).toBe(false)
    unmount()
    queryClient.clear()
  })

  it('não repete o POST em 503 e não altera o cache quando a transferência é rejeitada', async () => {
    const queryClient = createAppQueryClient({ retry: false })
    queryClient.setDefaultOptions({ mutations: { retry: 2, retryDelay: 0 } })
    queryClient.setQueryData(DASHBOARD_QUERY_KEYS.wallet, { balance: 1500 })
    let requests = 0
    mswServer.use(
      http.post(`${API_URL}/transfer`, () => {
        requests++
        return HttpResponse.json(
          {
            status: 503,
            code: 'authorizer_unavailable',
            detail: 'Indisponível',
          },
          { status: 503 },
        )
      }),
    )
    const { result, unmount } = renderHook(() => useTransferMutation(), {
      wrapper: ({ children }: { children: ReactNode }) => (
        <QueryClientProvider client={queryClient}>
          {children}
        </QueryClientProvider>
      ),
    })
    await act(async () => {
      await expect(
        result.current.mutateAsync({ amountCents: 1001, payer: 1, payee: 2 }),
      ).rejects.toMatchObject({ status: 503, code: 'authorizer_unavailable' })
    })
    await waitFor(() => expect(result.current.isError).toBe(true))
    expect(requests).toBe(1)
    expect(queryClient.getQueryData(DASHBOARD_QUERY_KEYS.wallet)).toEqual({
      balance: 1500,
    })
    expect(
      queryClient.getQueryState(DASHBOARD_QUERY_KEYS.wallet)?.isInvalidated,
    ).toBe(false)
    unmount()
    queryClient.clear()
  })
})
