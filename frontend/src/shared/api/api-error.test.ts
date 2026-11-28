import { describe, expect, it } from 'vitest'
import { ApiError, isApiError } from './api-error'

describe('api-error', () => {
  it('cria ApiError a partir de ProblemDetails preservando status, code, detail e errors por campo', () => {
    const error = ApiError.fromProblemDetails({
      type: 'https://dudupay.local/errors/insufficient_balance',
      title: 'Saldo insuficiente',
      status: 422,
      detail: 'O saldo disponível é menor que o valor da transferência.',
      code: 'insufficient_balance',
      errors: [{ field: 'value', message: 'Saldo insuficiente' }],
    })

    expect(error).toBeInstanceOf(Error)
    expect(error).toBeInstanceOf(ApiError)
    expect(isApiError(error)).toBe(true)
    expect(error.status).toBe(422)
    expect(error.code).toBe('insufficient_balance')
    expect(error.title).toBe('Saldo insuficiente')
    expect(error.detail).toBe(
      'O saldo disponível é menor que o valor da transferência.',
    )
    expect(error.message).toBe(
      'O saldo disponível é menor que o valor da transferência.',
    )
    expect(error.errors).toEqual([
      { field: 'value', message: 'Saldo insuficiente' },
    ])
  })

  it('cria ApiError de rede e erro desconhecido com códigos padronizados', () => {
    const networkError = ApiError.network()
    expect(networkError.status).toBe(0)
    expect(networkError.code).toBe('network_error')
    expect(networkError.errors).toEqual([])

    const unknownError = ApiError.unknown(502)
    expect(unknownError.status).toBe(502)
    expect(unknownError.code).toBe('unknown_error')
    expect(isApiError(new Error('comum'))).toBe(false)
  })
})
