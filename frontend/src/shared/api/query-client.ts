import { QueryClient } from '@tanstack/react-query'
import { isApiError } from './api-error'

const DEFAULT_STALE_TIME_MS = 30_000

export function shouldRetryQuery(
  failureCount: number,
  error: unknown,
): boolean {
  if (isApiError(error) && error.status >= 400 && error.status < 500) {
    return false
  }
  return failureCount < 1
}

export function createAppQueryClient(options?: {
  retry?: boolean
}): QueryClient {
  return new QueryClient({
    defaultOptions: {
      queries: {
        staleTime: DEFAULT_STALE_TIME_MS,
        refetchOnWindowFocus: false,
        retry: options?.retry === false ? false : shouldRetryQuery,
      },
      mutations: {
        retry: false,
      },
    },
  })
}
