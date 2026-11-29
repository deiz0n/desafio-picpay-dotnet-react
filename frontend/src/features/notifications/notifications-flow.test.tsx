import { act, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { http, HttpResponse } from 'msw'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { AppProviders } from '@/app/providers'
import { AppRoutes } from '@/app/router'
import { getApiBaseUrl } from '@/shared/api/http-client'
import { createAppQueryClient } from '@/shared/api/query-client'
import { getToken, setToken } from '@/shared/api/token-storage'
import { dashboardHandlers } from '@/test/dashboard-handlers'
import { mswServer } from '@/test/msw'
import {
  NEW_NOTIFICATION,
  READ_NOTIFICATION,
  UNREAD_NOTIFICATION,
} from '@/test/notification-fixtures'

const API_URL = getApiBaseUrl()

const COMMON_USER = {
  id: 1,
  name: 'Ana Souza',
  email: 'ana@dudupay.test',
  document: '52998224725',
  type: 'common' as const,
}

const MERCHANT_USER = {
  id: 4,
  name: 'Padaria do Zé',
  email: 'padaria@dudupay.test',
  document: '11222333000181',
  type: 'merchant' as const,
}

function renderApp(initialPath = '/') {
  const queryClient = createAppQueryClient({ retry: false })
  return render(
    <AppProviders queryClient={queryClient}>
      <MemoryRouter initialEntries={[initialPath]}>
        <AppRoutes />
      </MemoryRouter>
    </AppProviders>,
  )
}

describe('fluxo integrado de notificações no cabeçalho', () => {
  beforeEach(() => {
    mswServer.use(...dashboardHandlers)
  })

  afterEach(() => {
    vi.useRealTimers()
  })

  it('exibe o sino para usuário comum e lojista, oculta para visitante e atualiza o contador em até 30 s com o painel fechado', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true })
    const user = userEvent.setup({
      advanceTimers: vi.advanceTimersByTime.bind(vi),
    })

    const guestRender = renderApp('/login')
    await screen.findByRole('heading', { name: 'Entrar', level: 2 })
    expect(
      screen.queryByRole('button', { name: /^Notificações/ }),
    ).not.toBeInTheDocument()
    guestRender.unmount()

    let serverList = [READ_NOTIFICATION]
    setToken('mock-token-4')
    mswServer.use(
      http.get(`${API_URL}/users/me`, () => HttpResponse.json(MERCHANT_USER)),
      http.get(`${API_URL}/notifications`, () => HttpResponse.json(serverList)),
    )

    renderApp('/')

    expect(
      await within(screen.getByRole('banner')).findByRole('button', {
        name: 'Notificações',
      }),
    ).toBeInTheDocument()

    serverList = [NEW_NOTIFICATION, READ_NOTIFICATION]

    await act(async () => {
      await vi.advanceTimersByTimeAsync(30_000)
    })

    const updatedBell = await screen.findByRole('button', {
      name: 'Notificações (1 não lida)',
    })
    await user.click(updatedBell)

    const dialog = await screen.findByRole('dialog', { name: 'Notificações' })
    expect(dialog).toHaveTextContent('Bruno Lima')
  })

  it('persiste leitura individual e em lote ao fechar, reabrir e remontar a aplicação, atualiza lista em 404 e encerra a sessão em 401', async () => {
    const user = userEvent.setup()
    let serverList = [NEW_NOTIFICATION, UNREAD_NOTIFICATION, READ_NOTIFICATION]
    let forceUnauthorized = false
    let forceNotFound = false

    setToken('mock-token-1')
    mswServer.use(
      http.get(`${API_URL}/users/me`, () => HttpResponse.json(COMMON_USER)),
      http.get(`${API_URL}/notifications`, () => HttpResponse.json(serverList)),
      http.patch(`${API_URL}/notifications/:id`, ({ params }) => {
        if (forceNotFound) {
          serverList = serverList.filter((n) => n.id !== Number(params.id))
          return HttpResponse.json(
            {
              status: 404,
              code: 'not_found',
              detail: 'Notificação não encontrada.',
            },
            { status: 404 },
          )
        }
        const targetId = Number(params.id)
        serverList = serverList.map((n) =>
          n.id === targetId ? { ...n, read: true } : n,
        )
        const updated = serverList.find((n) => n.id === targetId)!
        return HttpResponse.json(updated)
      }),
      http.post(`${API_URL}/notifications/read-all`, () => {
        if (forceUnauthorized) {
          return HttpResponse.json(
            { status: 401, code: 'unauthorized', detail: 'Sessão expirada.' },
            { status: 401 },
          )
        }
        serverList = serverList.map((n) => ({ ...n, read: true }))
        return new HttpResponse(null, { status: 204 })
      }),
    )

    const firstMount = renderApp('/')

    const bell = await screen.findByRole('button', {
      name: 'Notificações (2 não lidas)',
    })
    await user.click(bell)

    await user.click(
      await screen.findByRole('button', {
        name: 'Marcar notificação de Bruno Lima (R$ 10,00) como lida',
      }),
    )

    expect(await screen.findByText('1 não lida')).toBeInTheDocument()

    await user.click(
      await screen.findByRole('button', { name: 'Marcar todas como lidas' }),
    )

    await waitFor(() => {
      expect(
        screen.queryByRole('button', { name: 'Marcar todas como lidas' }),
      ).not.toBeInTheDocument()
    })

    await user.keyboard('{Escape}')
    await waitFor(() => {
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    })
    firstMount.unmount()

    const secondMount = renderApp('/')
    const cleanBell = await within(screen.getByRole('banner')).findByRole(
      'button',
      {
        name: 'Notificações',
      },
    )
    await user.click(cleanBell)
    expect(
      await screen.findByRole('dialog', { name: 'Notificações' }),
    ).toBeInTheDocument()
    expect(screen.queryByText('Não lida')).not.toBeInTheDocument()
    secondMount.unmount()

    serverList = [UNREAD_NOTIFICATION, READ_NOTIFICATION]
    forceNotFound = true
    const thirdMount = renderApp('/')
    const bellBefore404 = await screen.findByRole('button', {
      name: 'Notificações (1 não lida)',
    })
    await user.click(bellBefore404)
    await user.click(
      await screen.findByRole('button', {
        name: 'Marcar notificação de Bruno Lima (R$ 50,00) como lida',
      }),
    )
    expect(await screen.findByRole('alert')).toHaveTextContent(
      /não está mais disponível|não encontrada/i,
    )
    await waitFor(() => {
      expect(screen.queryByText('Não lida')).not.toBeInTheDocument()
    })
    await user.keyboard('{Escape}')
    await within(screen.getByRole('banner')).findByRole('button', {
      name: 'Notificações',
    })
    thirdMount.unmount()

    forceNotFound = false
    serverList = [UNREAD_NOTIFICATION]
    forceUnauthorized = true
    setToken('mock-token-1')
    renderApp('/')

    const bellBefore401 = await screen.findByRole('button', {
      name: 'Notificações (1 não lida)',
    })
    await user.click(bellBefore401)
    await user.click(
      await screen.findByRole('button', { name: 'Marcar todas como lidas' }),
    )

    await screen.findByRole('heading', { name: 'Entrar', level: 2 })
    expect(getToken()).toBeNull()
  })
})
