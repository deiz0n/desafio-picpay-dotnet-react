import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from '@testing-library/react'
import { focusManager } from '@tanstack/react-query'
import { useState } from 'react'
import { http, HttpResponse } from 'msw'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { AppProviders } from '@/app/providers'
import { useAuth } from '@/features/auth/auth-context'
import { AUTH_ME_QUERY_KEY } from '@/features/auth/auth-provider'
import type { AuthUser } from '@/features/auth/types'
import { getApiBaseUrl } from '@/shared/api/http-client'
import { createAppQueryClient } from '@/shared/api/query-client'
import { clearToken, setToken } from '@/shared/api/token-storage'
import { mswServer } from '@/test/msw'
import {
  NEW_NOTIFICATION,
  READ_NOTIFICATION,
  UNREAD_NOTIFICATION,
} from '@/test/notification-fixtures'
import { notificationsQueryKey, useNotifications } from './hooks'

const API_URL = getApiBaseUrl()
const ANA: AuthUser = {
  id: 1,
  name: 'Ana Souza',
  email: 'ana@dudupay.test',
  document: '52998224725',
  type: 'common',
}
const BRUNO: AuthUser = {
  ...ANA,
  id: 2,
  name: 'Bruno Lima',
  email: 'bruno@dudupay.test',
}
const clients: ReturnType<typeof createAppQueryClient>[] = []

function Probe() {
  const notifications = useNotifications()
  const auth = useAuth()
  const [completedReads, setCompletedReads] = useState(0)
  return (
    <div>
      <span data-testid="account">{auth.user?.id ?? 'nenhum'}</span>
      <span data-testid="auth-status">{auth.status}</span>
      <span data-testid="items">{JSON.stringify(notifications.items)}</span>
      <span data-testid="unread">{notifications.unreadCount}</span>
      <span data-testid="completed-reads">{completedReads}</span>
      <span data-testid="query-error">
        {notifications.isInitialError || notifications.isRefreshError
          ? 'erro'
          : ''}
      </span>
      <span data-testid="read-error">
        {notifications.readError?.message ?? ''}
      </span>
      <span data-testid="marking">
        {notifications.isMarking ? 'sim' : 'não'}
      </span>
      <button
        onClick={() => {
          void notifications
            .markRead(1)
            .catch(() => {})
            .finally(() => {
              setCompletedReads((count) => count + 1)
            })
        }}
      >
        Ler uma
      </button>
      <button
        onClick={() => {
          void notifications.markAllRead().catch(() => {})
        }}
      >
        Ler todas
      </button>
      <button
        onClick={() => {
          void notifications.refetch()
        }}
      >
        Atualizar
      </button>
      <button onClick={auth.logout}>Sair</button>
      <button onClick={() => auth.setSession('mock-token-2', BRUNO)}>
        Trocar conta
      </button>
    </div>
  )
}

function renderNotifications(
  account: AuthUser | null = ANA,
  seedSession = true,
) {
  const queryClient = createAppQueryClient({ retry: false })
  clients.push(queryClient)
  if (account) {
    const token = `mock-token-${account.id}`
    setToken(token)
    if (seedSession)
      queryClient.setQueryData([...AUTH_ME_QUERY_KEY, token], account)
  } else clearToken()
  return {
    queryClient,
    ...render(
      <AppProviders queryClient={queryClient}>
        <Probe />
      </AppProviders>,
    ),
  }
}

describe('hook de notificações', () => {
  beforeEach(() => {
    // O polling usa intervalos; timeouts de rede/React continuam reais para o MSW.
    vi.useFakeTimers({ toFake: ['setInterval', 'clearInterval', 'Date'] })
    vi.setSystemTime(new Date('2026-11-28T12:00:00.000Z'))
    focusManager.setFocused(true)
    mswServer.use(http.get(`${API_URL}/users/me`, () => HttpResponse.json(ANA)))
  })

  afterEach(() => {
    cleanup()
    clients.splice(0).forEach((client) => client.clear())
    focusManager.setFocused(undefined)
    vi.useRealTimers()
  })

  it('conta não lidas a partir da lista e consulta novamente somente após 30 segundos', async () => {
    let reads = 0
    mswServer.use(
      http.get(`${API_URL}/notifications`, () => {
        reads++
        return HttpResponse.json(
          reads === 1
            ? [UNREAD_NOTIFICATION, READ_NOTIFICATION]
            : [NEW_NOTIFICATION, UNREAD_NOTIFICATION, READ_NOTIFICATION],
        )
      }),
    )
    renderNotifications()
    await waitFor(() =>
      expect(screen.getByTestId('unread')).toHaveTextContent(/^1$/),
    )
    await act(async () => {
      await vi.advanceTimersByTimeAsync(29_999)
    })
    expect(reads).toBe(1)
    await act(async () => {
      await vi.advanceTimersByTimeAsync(1)
    })
    await waitFor(() =>
      expect(screen.getByTestId('unread')).toHaveTextContent(/^2$/),
    )
    expect(reads).toBe(2)
  })

  it('pausa o polling em segundo plano e atualiza ao voltar à aba', async () => {
    let reads = 0
    mswServer.use(
      http.get(`${API_URL}/notifications`, () => {
        reads++
        return HttpResponse.json(
          reads === 1
            ? [UNREAD_NOTIFICATION]
            : [NEW_NOTIFICATION, UNREAD_NOTIFICATION],
        )
      }),
    )
    renderNotifications()
    await waitFor(() =>
      expect(screen.getByTestId('unread')).toHaveTextContent(/^1$/),
    )
    act(() => focusManager.setFocused(false))
    await act(async () => {
      await vi.advanceTimersByTimeAsync(60_000)
    })
    expect(reads).toBe(1)
    act(() => focusManager.setFocused(true))
    await waitFor(() =>
      expect(screen.getByTestId('unread')).toHaveTextContent(/^2$/),
    )
    expect(reads).toBe(2)
  })

  it('não consulta nem marca notificações sem sessão', async () => {
    let requests = 0
    mswServer.use(
      http.all(`${API_URL}/notifications*`, () => {
        requests++
        return HttpResponse.json([])
      }),
    )
    renderNotifications(null)
    fireEvent.click(screen.getByRole('button', { name: 'Ler uma' }))
    fireEvent.click(screen.getByRole('button', { name: 'Ler todas' }))
    await act(async () => {
      await vi.advanceTimersByTimeAsync(60_000)
    })
    expect(requests).toBe(0)
  })

  it('aguarda a sessão carregar antes de iniciar a consulta', async () => {
    let release = () => {}
    const pending = new Promise<void>((resolve) => {
      release = resolve
    })
    let reads = 0
    mswServer.use(
      http.get(`${API_URL}/users/me`, async () => {
        await pending
        return HttpResponse.json(ANA)
      }),
      http.get(`${API_URL}/notifications`, () => {
        reads++
        return HttpResponse.json([UNREAD_NOTIFICATION])
      }),
    )
    renderNotifications(ANA, false)
    try {
      expect(screen.getByTestId('auth-status')).toHaveTextContent('loading')
      await act(async () => {
        await vi.advanceTimersByTimeAsync(30_000)
      })
      expect(reads).toBe(0)
    } finally {
      release()
    }
    await waitFor(() =>
      expect(screen.getByTestId('unread')).toHaveTextContent(/^1$/),
    )
    expect(reads).toBe(1)
  })

  it('cancela consulta pendente ao sair e não recupera cache nem polling da sessão anterior', async () => {
    let release = () => {}
    const pending = new Promise<void>((resolve) => {
      release = resolve
    })
    let start = () => {}
    const started = new Promise<void>((resolve) => {
      start = resolve
    })
    let signal: AbortSignal | undefined
    let reads = 0
    mswServer.use(
      http.get(`${API_URL}/notifications`, async ({ request }) => {
        reads++
        signal = request.signal
        start()
        await pending
        return HttpResponse.json([UNREAD_NOTIFICATION])
      }),
    )
    const { queryClient } = renderNotifications()
    await started
    try {
      fireEvent.click(screen.getByRole('button', { name: 'Sair' }))
      expect(signal?.aborted).toBe(true)
    } finally {
      release()
    }
    await act(async () => {
      await vi.advanceTimersByTimeAsync(60_000)
    })
    expect(reads).toBe(1)
    expect(queryClient.getQueryData(notificationsQueryKey(1))).toBeUndefined()
    expect(screen.getByTestId('items')).toHaveTextContent(/^\[\]$/)
  })

  it('isola a lista por conta sem reutilizar os itens da conta anterior', async () => {
    const other = {
      ...NEW_NOTIFICATION,
      id: 20,
      from: { id: 1, name: 'Ana Souza' },
      read: true,
    }
    mswServer.use(
      http.get(`${API_URL}/notifications`, ({ request }) =>
        HttpResponse.json(
          request.headers.get('authorization') === 'Bearer mock-token-1'
            ? [UNREAD_NOTIFICATION]
            : [other],
        ),
      ),
    )
    renderNotifications()
    await waitFor(() =>
      expect(screen.getByTestId('items')).toHaveTextContent('Bruno Lima'),
    )
    fireEvent.click(screen.getByRole('button', { name: 'Trocar conta' }))
    expect(screen.getByTestId('items')).not.toHaveTextContent('Bruno Lima')
    await waitFor(() =>
      expect(screen.getByTestId('items')).toHaveTextContent('Ana Souza'),
    )
    expect(screen.getByTestId('unread')).toHaveTextContent(/^0$/)
  })

  it('só muda leitura após confirmação e impede ações duplicadas ou conflitantes', async () => {
    let read = false
    let patches = 0
    let bulk = 0
    let release = () => {}
    const pending = new Promise<void>((resolve) => {
      release = resolve
    })
    let start = () => {}
    const started = new Promise<void>((resolve) => {
      start = resolve
    })
    mswServer.use(
      http.get(`${API_URL}/notifications`, () =>
        HttpResponse.json([{ ...UNREAD_NOTIFICATION, read }]),
      ),
      http.patch(`${API_URL}/notifications/1`, async () => {
        patches++
        start()
        await pending
        read = true
        return HttpResponse.json({ ...UNREAD_NOTIFICATION, read })
      }),
      http.post(`${API_URL}/notifications/read-all`, () => {
        bulk++
        return new HttpResponse(null, { status: 204 })
      }),
    )
    renderNotifications()
    await waitFor(() =>
      expect(screen.getByTestId('unread')).toHaveTextContent(/^1$/),
    )
    fireEvent.click(screen.getByRole('button', { name: 'Ler uma' }))
    await started
    try {
      await waitFor(() =>
        expect(screen.getByTestId('marking')).toHaveTextContent('sim'),
      )
      fireEvent.click(screen.getByRole('button', { name: 'Ler uma' }))
      fireEvent.click(screen.getByRole('button', { name: 'Ler todas' }))
      expect(screen.getByTestId('unread')).toHaveTextContent(/^1$/)
      expect(patches).toBe(1)
      expect(bulk).toBe(0)
    } finally {
      release()
    }
    await waitFor(() =>
      expect(screen.getByTestId('unread')).toHaveTextContent(/^0$/),
    )
    expect(patches).toBe(1)
    expect(bulk).toBe(0)
  })

  it('marca todas usando a lista atual do servidor e mantém uma notificação nova não lida', async () => {
    let completed = false
    let release = () => {}
    const pending = new Promise<void>((resolve) => {
      release = resolve
    })
    mswServer.use(
      http.get(`${API_URL}/notifications`, () =>
        HttpResponse.json(
          completed
            ? [NEW_NOTIFICATION, { ...UNREAD_NOTIFICATION, read: true }]
            : [UNREAD_NOTIFICATION],
        ),
      ),
      http.post(`${API_URL}/notifications/read-all`, async () => {
        await pending
        completed = true
        return new HttpResponse(null, { status: 204 })
      }),
    )
    renderNotifications()
    await waitFor(() =>
      expect(screen.getByTestId('unread')).toHaveTextContent(/^1$/),
    )
    fireEvent.click(screen.getByRole('button', { name: 'Ler todas' }))
    try {
      await waitFor(() =>
        expect(screen.getByTestId('marking')).toHaveTextContent('sim'),
      )
      expect(screen.getByTestId('items')).not.toHaveTextContent('"read":true')
    } finally {
      release()
    }
    await waitFor(() =>
      expect(screen.getByTestId('items')).toHaveTextContent('"id":3'),
    )
    expect(screen.getByTestId('unread')).toHaveTextContent(/^1$/)
    expect(screen.getByTestId('items')).toHaveTextContent('"read":true')
  })

  it('descarta resposta antiga de polling para não desfazer leitura confirmada', async () => {
    let reads = 0
    let read = false
    let release = () => {}
    const pending = new Promise<void>((resolve) => {
      release = resolve
    })
    let start = () => {}
    const started = new Promise<void>((resolve) => {
      start = resolve
    })
    let oldSignal: AbortSignal | undefined
    mswServer.use(
      http.get(`${API_URL}/notifications`, async ({ request }) => {
        reads++
        if (reads === 2) {
          oldSignal = request.signal
          start()
          await pending
          return HttpResponse.json([UNREAD_NOTIFICATION])
        }
        return HttpResponse.json([{ ...UNREAD_NOTIFICATION, read }])
      }),
      http.patch(`${API_URL}/notifications/1`, () => {
        read = true
        return HttpResponse.json({ ...UNREAD_NOTIFICATION, read })
      }),
    )
    const { queryClient } = renderNotifications()
    await waitFor(() =>
      expect(screen.getByTestId('unread')).toHaveTextContent(/^1$/),
    )
    await act(async () => {
      await vi.advanceTimersByTimeAsync(30_000)
    })
    await started
    try {
      fireEvent.click(screen.getByRole('button', { name: 'Ler uma' }))
      await waitFor(() =>
        expect(screen.getByTestId('unread')).toHaveTextContent(/^0$/),
      )
      expect(oldSignal?.aborted).toBe(true)
    } finally {
      release()
    }
    await pending
    expect(queryClient.getQueryData(notificationsQueryKey(1))).toEqual([
      { ...UNREAD_NOTIFICATION, read: true },
    ])
  })

  it('preserva lista e contador em erro de atualização e permite nova tentativa', async () => {
    let fail = false
    mswServer.use(
      http.get(`${API_URL}/notifications`, () =>
        fail
          ? new HttpResponse(null, { status: 500 })
          : HttpResponse.json([UNREAD_NOTIFICATION]),
      ),
    )
    renderNotifications()
    await waitFor(() =>
      expect(screen.getByTestId('unread')).toHaveTextContent(/^1$/),
    )
    fail = true
    fireEvent.click(screen.getByRole('button', { name: 'Atualizar' }))
    await waitFor(() =>
      expect(screen.getByTestId('query-error')).toHaveTextContent('erro'),
    )
    expect(screen.getByTestId('unread')).toHaveTextContent(/^1$/)
    expect(screen.getByTestId('items')).toHaveTextContent('Bruno Lima')
    fail = false
    fireEvent.click(screen.getByRole('button', { name: 'Atualizar' }))
    await waitFor(() =>
      expect(screen.getByTestId('query-error')).toBeEmptyDOMElement(),
    )
  })

  it.each(['one', 'all'])(
    'não repete nem simula sucesso na falha de leitura %s',
    async (kind) => {
      let requests = 0
      mswServer.use(
        http.get(`${API_URL}/notifications`, () =>
          HttpResponse.json([UNREAD_NOTIFICATION]),
        ),
        http.patch(`${API_URL}/notifications/1`, () => {
          requests++
          return new HttpResponse(null, { status: 500 })
        }),
        http.post(`${API_URL}/notifications/read-all`, () => {
          requests++
          return new HttpResponse(null, { status: 500 })
        }),
      )
      const { queryClient } = renderNotifications()
      queryClient.setDefaultOptions({ mutations: { retry: 2, retryDelay: 0 } })
      await waitFor(() =>
        expect(screen.getByTestId('unread')).toHaveTextContent(/^1$/),
      )
      fireEvent.click(
        screen.getByRole('button', {
          name: kind === 'one' ? 'Ler uma' : 'Ler todas',
        }),
      )
      await waitFor(() =>
        expect(screen.getByTestId('read-error')).not.toBeEmptyDOMElement(),
      )
      expect(requests).toBe(1)
      expect(screen.getByTestId('unread')).toHaveTextContent(/^1$/)
      expect(queryClient.getQueryData(notificationsQueryKey(1))).toEqual([
        UNREAD_NOTIFICATION,
      ])
    },
  )

  it('atualiza a lista em 404 sem marcar localmente um item que não existe', async () => {
    let missing = false
    mswServer.use(
      http.get(`${API_URL}/notifications`, () =>
        HttpResponse.json(missing ? [] : [UNREAD_NOTIFICATION]),
      ),
      http.patch(`${API_URL}/notifications/1`, () => {
        missing = true
        return HttpResponse.json(
          { status: 404, code: 'not_found' },
          { status: 404 },
        )
      }),
    )
    renderNotifications()
    await waitFor(() =>
      expect(screen.getByTestId('unread')).toHaveTextContent(/^1$/),
    )
    fireEvent.click(screen.getByRole('button', { name: 'Ler uma' }))
    await waitFor(() =>
      expect(screen.getByTestId('read-error')).not.toBeEmptyDOMElement(),
    )
    expect(screen.getByTestId('items')).toHaveTextContent(/^\[\]$/)
    expect(screen.getByTestId('unread')).toHaveTextContent(/^0$/)
  })

  it('não recria o cache após logout se uma confirmação de leitura chegar atrasada', async () => {
    let release = () => {}
    const pending = new Promise<void>((resolve) => {
      release = resolve
    })
    let start = () => {}
    const started = new Promise<void>((resolve) => {
      start = resolve
    })
    mswServer.use(
      http.get(`${API_URL}/notifications`, () =>
        HttpResponse.json([UNREAD_NOTIFICATION]),
      ),
      http.patch(`${API_URL}/notifications/1`, async () => {
        start()
        await pending
        return HttpResponse.json({ ...UNREAD_NOTIFICATION, read: true })
      }),
    )
    const { queryClient } = renderNotifications()
    await waitFor(() =>
      expect(screen.getByTestId('unread')).toHaveTextContent(/^1$/),
    )
    fireEvent.click(screen.getByRole('button', { name: 'Ler uma' }))
    await started
    try {
      fireEvent.click(screen.getByRole('button', { name: 'Sair' }))
    } finally {
      release()
    }
    await waitFor(() =>
      expect(screen.getByTestId('completed-reads')).toHaveTextContent(/^1$/),
    )
    expect(queryClient.getQueryData(notificationsQueryKey(1))).toBeUndefined()
    expect(screen.getByTestId('items')).toHaveTextContent(/^\[\]$/)
  })
})
