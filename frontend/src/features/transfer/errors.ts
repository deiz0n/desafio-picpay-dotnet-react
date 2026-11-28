import { isApiError } from '@/shared/api/api-error'
import type { TransferFormInput } from './schemas'

const MESSAGES: Readonly<Record<string, string>> = {
  invalid_value: 'Informe um valor maior que zero.',
  same_user: 'Você não pode transferir para a própria conta.',
  merchant_cannot_send: 'Lojistas só podem receber transferências.',
  insufficient_balance: 'Saldo insuficiente para esta transferência.',
  validation_error: 'Confira os dados informados.',
  user_not_found: 'Pagador ou destinatário não encontrado.',
  payer_mismatch: 'O pagador não corresponde à sua sessão. Entre novamente.',
  transfer_denied: 'Transferência negada pelo autorizador.',
  authorizer_unavailable:
    'Autorizador indisponível. Tente novamente mais tarde.',
}

export function getTransferErrorMessage(error: unknown): string {
  if (isTransferOutcomeUncertain(error)) {
    return 'Não foi possível confirmar o resultado da transferência. Consulte o extrato antes de tentar novamente.'
  }
  if (isApiError(error)) {
    const message = Object.hasOwn(MESSAGES, error.code)
      ? MESSAGES[error.code]
      : undefined
    if (message) return message
    if (error.status > 0 && error.status < 500) {
      return 'Não foi possível realizar a transferência. Confira os dados informados.'
    }
  }
  return 'Não foi possível confirmar o resultado da transferência. Consulte o extrato antes de tentar novamente.'
}

export function isTransferOutcomeUncertain(error: unknown): boolean {
  return (
    !isApiError(error) ||
    error.status === 0 ||
    (error.status >= 500 && error.code !== 'authorizer_unavailable')
  )
}

export function mapTransferField(
  field: string,
): keyof TransferFormInput | null {
  if (field === 'value') return 'amount'
  if (field === 'payee') return 'recipientSearch'
  return null
}
