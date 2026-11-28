import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import type { UserType } from '@/features/auth/types'
import { DASHBOARD_QUERY_KEYS } from '@/features/dashboard/api'
import { httpClient } from '@/shared/api/http-client'
import { amountInCentsSchema, recipientSearchSchema } from './schemas'
import { isTransferOutcomeUncertain } from './errors'

export interface Recipient {
  id: number
  name: string
  type: UserType
}

export interface TransferCommand {
  amountCents: number
  payer: number
  payee: number
}

export interface TransferResponse {
  id: number
  value: number
  payer: number
  payee: number
  createdAt: string
}

export async function searchRecipients(search: string, signal?: AbortSignal) {
  const normalized = recipientSearchSchema.parse(search)
  return httpClient.get<Recipient[]>(
    `/users?search=${encodeURIComponent(normalized)}`,
    { signal },
  )
}

export async function createTransfer(command: TransferCommand) {
  const amountCents = amountInCentsSchema.parse(command.amountCents)
  return httpClient.post<TransferResponse>('/transfer', {
    value: amountCents / 100,
    payer: command.payer,
    payee: command.payee,
  })
}

export function useRecipientSearch(search: string | null) {
  return useQuery({
    queryKey: ['users', 'search', search],
    queryFn: ({ signal }) => searchRecipients(search ?? '', signal),
    enabled: search !== null,
  })
}

export function useTransferMutation() {
  const queryClient = useQueryClient()
  const invalidateDashboard = async () => {
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: DASHBOARD_QUERY_KEYS.wallet }),
      queryClient.invalidateQueries({
        queryKey: DASHBOARD_QUERY_KEYS.transactions,
      }),
    ])
  }
  return useMutation({
    mutationFn: createTransfer,
    retry: false,
    onSuccess: invalidateDashboard,
    onError: async (error) => {
      if (isTransferOutcomeUncertain(error)) await invalidateDashboard()
    },
  })
}
