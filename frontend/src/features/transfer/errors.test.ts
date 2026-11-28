import { describe, expect, it } from 'vitest'
import { ApiError } from '@/shared/api/api-error'
import {
  getTransferErrorMessage,
  isTransferOutcomeUncertain,
  mapTransferField,
} from './errors'

describe('erros de transferência', () => {
  it.each([
    ['invalid_value', 422, 'Informe um valor maior que zero.'],
    ['same_user', 422, 'Você não pode transferir para a própria conta.'],
    ['merchant_cannot_send', 422, 'Lojistas só podem receber transferências.'],
    [
      'insufficient_balance',
      422,
      'Saldo insuficiente para esta transferência.',
    ],
    ['validation_error', 422, 'Confira os dados informados.'],
    ['user_not_found', 404, 'Pagador ou destinatário não encontrado.'],
    [
      'payer_mismatch',
      403,
      'O pagador não corresponde à sua sessão. Entre novamente.',
    ],
    ['transfer_denied', 403, 'Transferência negada pelo autorizador.'],
    [
      'authorizer_unavailable',
      503,
      'Autorizador indisponível. Tente novamente mais tarde.',
    ],
  ])(
    'escolhe a mensagem pelo code %s, não pelo detalhe do servidor',
    (code, status, expected) => {
      const error = new ApiError({
        status,
        code,
        title: 'Erro',
        detail: 'Detalhe genérico',
      })
      expect(getTransferErrorMessage(error)).toBe(expected)
      expect(isTransferOutcomeUncertain(error)).toBe(false)
    },
  )

  it.each([
    ApiError.network(),
    ApiError.unknown(500),
    ApiError.unknown(502),
    new Error('Resposta ilegível'),
  ])('não afirma falha definitiva quando o resultado é incerto', (error) => {
    expect(getTransferErrorMessage(error)).toBe(
      'Não foi possível confirmar o resultado da transferência. Consulte o extrato antes de tentar novamente.',
    )
    expect(isTransferOutcomeUncertain(error)).toBe(true)
  })

  it('usa mensagem genérica para um erro de rejeição desconhecido', () => {
    expect(getTransferErrorMessage(ApiError.unknown(409))).toBe(
      'Não foi possível realizar a transferência. Confira os dados informados.',
    )
  })

  it('associa erros de value e payee aos campos e mantém payer como erro geral', () => {
    expect(mapTransferField('value')).toBe('amount')
    expect(mapTransferField('payee')).toBe('recipientSearch')
    expect(mapTransferField('payer')).toBeNull()
    expect(mapTransferField('unknown')).toBeNull()
  })
})
