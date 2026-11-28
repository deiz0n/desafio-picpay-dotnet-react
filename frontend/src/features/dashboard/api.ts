import { useQuery } from '@tanstack/react-query'
import { httpClient } from '@/shared/api/http-client'

export interface WalletResponse {
  userId: number
  balance: number
}

export type TransactionKind = 'sent' | 'received' | 'welcome_credit'

export interface TransactionCounterparty {
  id: number
  name: string
}

export interface TransactionItem {
  id: number
  kind: TransactionKind
  value: number
  counterparty: TransactionCounterparty | null
  createdAt: string
}

export interface TransactionsSummaryResponse {
  month: string
  sent: number
  received: number
}

export const DASHBOARD_QUERY_KEYS = {
  transactions: ['transactions', 'me'] as const,
  wallet: ['wallets', 'me'] as const,
  summary: ['transactions', 'me', 'summary'] as const,
  recentTransactions: (limit: number) =>
    ['transactions', 'me', { limit }] as const,
}

export function fetchCurrentWallet(signal?: AbortSignal) {
  return httpClient.get<WalletResponse>('/wallets/me', { signal })
}

export function fetchTransactionsSummary(signal?: AbortSignal) {
  return httpClient.get<TransactionsSummaryResponse>(
    '/transactions/me/summary',
    { signal },
  )
}

export function fetchRecentTransactions(limit = 5, signal?: AbortSignal) {
  return httpClient.get<TransactionItem[]>(`/transactions/me?limit=${limit}`, {
    signal,
  })
}

export function useWallet() {
  return useQuery({
    queryKey: DASHBOARD_QUERY_KEYS.wallet,
    queryFn: ({ signal }) => fetchCurrentWallet(signal),
  })
}

export function useTransactionsSummary() {
  return useQuery({
    queryKey: DASHBOARD_QUERY_KEYS.summary,
    queryFn: ({ signal }) => fetchTransactionsSummary(signal),
  })
}

export function useRecentTransactions(limit = 5) {
  return useQuery({
    queryKey: DASHBOARD_QUERY_KEYS.recentTransactions(limit),
    queryFn: ({ signal }) => fetchRecentTransactions(limit, signal),
  })
}
