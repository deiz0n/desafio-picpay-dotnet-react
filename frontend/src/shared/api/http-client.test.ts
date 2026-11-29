import { http, HttpResponse } from 'msw'
import { describe, expect, it, vi } from 'vitest'
import { mswServer } from '@/test/msw'
import { ApiError } from './api-error'
import { getApiBaseUrl, httpClient, onUnauthorized } from './http-client'
import { setToken } from './token-storage'

const API_URL = getApiBaseUrl()

describe('http-client', () => {
  it('não encerra uma sessão nova por um 401 atrasado da sessão anterior', async () => {
    setToken('mock-token-1')
    const listener = vi.fn()
    const unsubscribe = onUnauthorized(listener)
    let release = () => {}
    const pending = new Promise<void>((resolve) => {
      release = resolve
    })
    let start = () => {}
    const started = new Promise<void>((resolve) => {
      start = resolve
    })
    mswServer.use(
      http.patch(`${API_URL}/notifications/1`, async () => {
        start()
        await pending
        return new HttpResponse(null, { status: 401 })
      }),
    )
    const response = expect(
      httpClient.patch('/notifications/1', { read: true }),
    ).rejects.toMatchObject({ status: 401 })
    try {
      await started
      setToken('mock-token-2')
      release()
      await response
      expect(listener).not.toHaveBeenCalled()
    } finally {
      release()
      unsubscribe()
    }
  })

  it('envia Authorization Bearer quando há token e devolve JSON em respostas 200/201', async () => {
    setToken('mock-token-1')
    let receivedAuth: string | null = null

    mswServer.use(
      http.get(`${API_URL}/wallets/me`, ({ request }) => {
        receivedAuth = request.headers.get('authorization')
        return HttpResponse.json({ userId: 1, balance: 1500.0 })
      }),
    )

    const wallet = await httpClient.get<{ userId: number; balance: number }>(
      '/wallets/me',
    )

    expect(receivedAuth).toBe('Bearer mock-token-1')
    expect(wallet).toEqual({ userId: 1, balance: 1500.0 })
  })

  it('retorna undefined em respostas 204 No Content', async () => {
    setToken('mock-token-1')
    mswServer.use(
      http.post(`${API_URL}/notifications/read-all`, () => {
        return new HttpResponse(null, { status: 204 })
      }),
    )

    const result = await httpClient.post<void>('/notifications/read-all')
    expect(result).toBeUndefined()
  })

  it('converte resposta application/problem+json em ApiError com status, code e errors', async () => {
    mswServer.use(
      http.post(`${API_URL}/transfer`, () => {
        return HttpResponse.json(
          {
            type: 'https://dudupay.local/errors/insufficient_balance',
            title: 'Saldo insuficiente',
            status: 422,
            detail: 'O saldo disponível é menor que o valor da transferência.',
            code: 'insufficient_balance',
            errors: [{ field: 'value', message: 'Saldo insuficiente' }],
          },
          {
            status: 422,
            headers: { 'Content-Type': 'application/problem+json' },
          },
        )
      }),
    )

    await expect(
      httpClient.post('/transfer', { value: 9999, payer: 1, payee: 2 }),
    ).rejects.toSatisfy((err: unknown) => {
      expect(err).toBeInstanceOf(ApiError)
      const apiErr = err as ApiError
      expect(apiErr.status).toBe(422)
      expect(apiErr.code).toBe('insufficient_balance')
      expect(apiErr.errors).toEqual([
        { field: 'value', message: 'Saldo insuficiente' },
      ])
      return true
    })
  })

  it('converte falha de rede em ApiError com status 0 e code network_error', async () => {
    mswServer.use(
      http.get(`${API_URL}/wallets/me`, () => {
        return HttpResponse.error()
      }),
    )

    await expect(httpClient.get('/wallets/me')).rejects.toMatchObject({
      name: 'ApiError',
      status: 0,
      code: 'network_error',
    })
  })

  it('dispara onUnauthorized ao receber 401 quando a requisição tinha token', async () => {
    setToken('mock-token-expirado')
    const listener = vi.fn()
    const unsubscribe = onUnauthorized(listener)

    mswServer.use(
      http.get(`${API_URL}/users/me`, () => {
        return HttpResponse.json(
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
        )
      }),
    )

    try {
      await expect(httpClient.get('/users/me')).rejects.toMatchObject({
        status: 401,
        code: 'unauthorized',
      })
      expect(listener).toHaveBeenCalledTimes(1)
    } finally {
      unsubscribe()
    }
  })

  it('não dispara onUnauthorized em 401 quando a requisição não tinha token (ex.: login)', async () => {
    const listener = vi.fn()
    const unsubscribe = onUnauthorized(listener)

    mswServer.use(
      http.post(`${API_URL}/auth/login`, () => {
        return HttpResponse.json(
          {
            type: 'https://dudupay.local/errors/invalid_credentials',
            title: 'Credenciais inválidas',
            status: 401,
            detail: 'E-mail ou senha incorretos.',
            code: 'invalid_credentials',
          },
          {
            status: 401,
            headers: { 'Content-Type': 'application/problem+json' },
          },
        )
      }),
    )

    try {
      await expect(
        httpClient.post(
          '/auth/login',
          { email: 'ana@dudupay.test' },
          { auth: false },
        ),
      ).rejects.toMatchObject({
        status: 401,
        code: 'invalid_credentials',
      })
      expect(listener).not.toHaveBeenCalled()
    } finally {
      unsubscribe()
    }
  })
})
