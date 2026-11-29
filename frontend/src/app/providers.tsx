import { type QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { useState, type ReactNode } from 'react'
import { ThemeProvider } from '@/components/theme/theme-provider'
import { AuthProvider } from '@/features/auth/auth-provider'
import { NotificationsDrawerProvider } from '@/features/notifications/drawer-provider'
import { createAppQueryClient } from '@/shared/api/query-client'

interface AppProvidersProps {
  children: ReactNode
  queryClient?: QueryClient
}

export function AppProviders({
  children,
  queryClient: externalQueryClient,
}: AppProvidersProps) {
  const [internalQueryClient] = useState(() => createAppQueryClient())
  const queryClient = externalQueryClient ?? internalQueryClient

  return (
    <ThemeProvider>
      <QueryClientProvider client={queryClient}>
        <AuthProvider>
          <NotificationsDrawerProvider>{children}</NotificationsDrawerProvider>
        </AuthProvider>
      </QueryClientProvider>
    </ThemeProvider>
  )
}
