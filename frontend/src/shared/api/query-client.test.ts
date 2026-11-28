import { describe, expect, it } from 'vitest'
import { ApiError } from './api-error'
import { createAppQueryClient, shouldRetryQuery } from './query-client'

describe('query-client', () => {
  it('não repete chamadas quando o erro é ApiError 4xx e permite retry em 5xx ou rede', () => {
    expect(
      shouldRetryQuery(
        0,
        ApiError.fromProblemDetails({ status: 401, code: 'unauthorized' }),
      ),
    ).toBe(false)
    expect(
      shouldRetryQuery(
        0,
        ApiError.fromProblemDetails({
          status: 422,
          code: 'validation_error',
        }),
      ),
    ).toBe(false)
    expect(
      shouldRetryQuery(
        0,
        ApiError.fromProblemDetails({
          status: 503,
          code: 'authorizer_unavailable',
        }),
      ),
    ).toBe(true)
    expect(shouldRetryQuery(1, ApiError.network())).toBe(false)
    expect(shouldRetryQuery(0, ApiError.network())).toBe(true)
  })

  it('cria QueryClient com staleTime configurado e opção de desabilitar retry', () => {
    const prodClient = createAppQueryClient()
    expect(prodClient.getDefaultOptions().queries?.staleTime).toBe(30_000)

    const testClient = createAppQueryClient({ retry: false })
    expect(testClient.getDefaultOptions().queries?.retry).toBe(false)
  })
})
