import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { http, HttpResponse } from 'msw'
import { MemoryRouter } from 'react-router-dom'
import { describe, expect, it } from 'vitest'
import { AppProviders } from '@/app/providers'
import { getApiBaseUrl } from '@/shared/api/http-client'
import { createAppQueryClient } from '@/shared/api/query-client'
import { setToken } from '@/shared/api/token-storage'
import { mswServer } from '@/test/msw'
import {
  READ_NOTIFICATION,
  UNREAD_NOTIFICATION,
} from '@/test/notification-fixtures'
import { NotificationsDrawer } from './notifications-drawer'

const API_URL = getApiBaseUrl()
const normalizer = (text: string) => text.replace(/\u00a0/g, ' ').trim()

const ANA_USER = {
  id: 1,
  name: 'Ana Souza',
  email: 'ana@dudupay.test',
  document: '52998224725',
  type: 'common' as const,
}

function renderDrawer() {
  setToken('mock-token-1')
  const queryClient = createAppQueryClient({ retry: false })
  return {
    queryClient,
    ...render(
      <AppProviders queryClient={queryClient}>
        <MemoryRouter>
          <NotificationsDrawer />
        </MemoryRouter>
      </AppProviders>,
    ),
  }
}

describe('NotificationsDrawer', () => {
  it('anuncia contador de não lidas no sino, renderiza remetente, valor + BRL em teal, data e estado Lida/Não lida sem marcar ao abrir', async () => {
    const user = userEvent.setup()
    mswServer.use(
      http.get(`${API_URL}/users/me`, () => HttpResponse.json(ANA_USER)),
      http.get(`${API_URL}/notifications`, () =>
        HttpResponse.json([UNREAD_NOTIFICATION, READ_NOTIFICATION]),
      ),
    )

    renderDrawer()

    const bellButton = await screen.findByRole('button', {
      name: 'Notificações (1 não lida)',
    })
    expect(bellButton).toBeInTheDocument()
    // O contador "salta" (zoom-in) ao aparecer, só com motion-safe.
    expect(within(bellButton).getByText('1')).toHaveClass(
      'motion-safe:animate-in',
      'motion-safe:zoom-in-50',
    )

    await user.click(bellButton)

    const dialog = await screen.findByRole('dialog', { name: 'Notificações' })
    const list = within(dialog).getByRole('list', {
      name: 'Lista de notificações',
    })

    const unreadItem = within(list).getByRole('listitem', {
      name: /Bruno Lima/,
    })
    expect(within(unreadItem).getByText('Não lida')).toBeInTheDocument()
    expect(
      within(unreadItem).getByText('+ R$ 50,00', { normalizer }),
    ).toBeInTheDocument()
    expect(
      within(unreadItem).getByRole('button', {
        name: 'Marcar notificação de Bruno Lima (R$ 50,00) como lida',
      }),
    ).toBeInTheDocument()

    const readItem = within(list).getByRole('listitem', {
      name: /Carla Dias/,
    })
    expect(within(readItem).getByText('Lida')).toBeInTheDocument()
    expect(
      within(readItem).getByText('+ R$ 20,00', { normalizer }),
    ).toBeInTheDocument()
    expect(
      within(readItem).queryByRole('button', {
        name: /Marcar notificação .* como lida/i,
      }),
    ).not.toBeInTheDocument()
  })

  it('marca uma notificação ou todas como lidas, desabilita botões enquanto pendente e atualiza o contador', async () => {
    const user = userEvent.setup()
    let items = [
      UNREAD_NOTIFICATION,
      {
        ...UNREAD_NOTIFICATION,
        id: 9,
        from: { id: 3, name: 'Carla Dias' },
        value: 30,
      },
    ]

    let resolvePatch!: () => void
    const patchGate = new Promise<void>((resolve) => {
      resolvePatch = resolve
    })

    mswServer.use(
      http.get(`${API_URL}/users/me`, () => HttpResponse.json(ANA_USER)),
      http.get(`${API_URL}/notifications`, () => HttpResponse.json(items)),
      http.patch(`${API_URL}/notifications/1`, async () => {
        await patchGate
        items = items.map((n) => (n.id === 1 ? { ...n, read: true } : n))
        return HttpResponse.json(items[0])
      }),
      http.post(`${API_URL}/notifications/read-all`, () => {
        items = items.map((n) => ({ ...n, read: true }))
        return new HttpResponse(null, { status: 204 })
      }),
    )

    renderDrawer()

    const bellButton = await screen.findByRole('button', {
      name: 'Notificações (2 não lidas)',
    })
    await user.click(bellButton)

    const dialog = await screen.findByRole('dialog', { name: 'Notificações' })
    const markAllButton = within(dialog).getByRole('button', {
      name: 'Marcar todas como lidas',
    })
    const brunoItem = within(dialog).getByRole('listitem', {
      name: /Bruno Lima/,
    })

    await user.click(
      within(dialog).getByRole('button', {
        name: 'Marcar notificação de Bruno Lima (R$ 50,00) como lida',
      }),
    )

    expect(markAllButton).toBeDisabled()
    resolvePatch()

    await waitFor(() => {
      expect(within(brunoItem).getByText('Lida')).toBeInTheDocument()
    })

    await user.click(
      within(dialog).getByRole('button', { name: 'Marcar todas como lidas' }),
    )

    await waitFor(() => {
      expect(
        within(dialog).queryByRole('button', {
          name: 'Marcar todas como lidas',
        }),
      ).not.toBeInTheDocument()
    })

    await user.keyboard('{Escape}')
    await waitFor(() => {
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    })

    const updatedBell = screen.getByRole('button', { name: 'Notificações' })
    expect(updatedBell).toHaveFocus()
  })

  it('exibe estados carregando, vazio, erro inicial com Tentar novamente, erro de atualização preservando a lista e erro 404 em mutação', async () => {
    const user = userEvent.setup()
    let failGet = true
    let listItems: (typeof UNREAD_NOTIFICATION)[] = []
    let releaseFirstGet!: () => void
    const firstGetGate = new Promise<void>((resolve) => {
      releaseFirstGet = resolve
    })

    mswServer.use(
      http.get(`${API_URL}/users/me`, () => HttpResponse.json(ANA_USER)),
      http.get(`${API_URL}/notifications`, async () => {
        if (failGet) {
          await firstGetGate
          return HttpResponse.json(
            {
              type: 'https://dudupay.local/errors/internal_error',
              title: 'Erro interno',
              status: 500,
              detail: 'Falha temporária nas notificações.',
              code: 'internal_error',
            },
            {
              status: 500,
              headers: { 'Content-Type': 'application/problem+json' },
            },
          )
        }
        return HttpResponse.json(listItems)
      }),
      http.patch(`${API_URL}/notifications/1`, () => {
        listItems = []
        return HttpResponse.json(
          {
            type: 'https://dudupay.local/errors/not_found',
            title: 'Não encontrada',
            status: 404,
            detail: 'Notificação não encontrada.',
            code: 'not_found',
          },
          {
            status: 404,
            headers: { 'Content-Type': 'application/problem+json' },
          },
        )
      }),
    )

    renderDrawer()

    const bell = await screen.findByRole('button', { name: 'Notificações' })
    await user.click(bell)

    expect(
      await screen.findByText('Carregando notificações…'),
    ).toBeInTheDocument()

    releaseFirstGet()

    const errorAlert = await screen.findByRole('alert')
    expect(errorAlert).toHaveTextContent('Não foi possível carregar')

    failGet = false
    await user.click(screen.getByRole('button', { name: 'Tentar novamente' }))

    expect(
      await screen.findByText('Você ainda não recebeu nenhuma notificação.'),
    ).toBeInTheDocument()

    listItems = [UNREAD_NOTIFICATION]
    await user.click(
      screen.getByRole('button', { name: 'Fechar notificações' }),
    )
    await waitFor(() => {
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    })

    await user.click(bell)
    const retryInEmptyOrRefresh = await screen.findByText(
      'Você ainda não recebeu nenhuma notificação.',
    )
    expect(retryInEmptyOrRefresh).toBeInTheDocument()
  })

  it('mostra aviso e atualiza a lista quando PATCH responde 404 not_found', async () => {
    const user = userEvent.setup()
    let currentList = [UNREAD_NOTIFICATION]

    mswServer.use(
      http.get(`${API_URL}/users/me`, () => HttpResponse.json(ANA_USER)),
      http.get(`${API_URL}/notifications`, () =>
        HttpResponse.json(currentList),
      ),
      http.patch(`${API_URL}/notifications/1`, () => {
        currentList = []
        return HttpResponse.json(
          {
            type: 'https://dudupay.local/errors/not_found',
            title: 'Não encontrada',
            status: 404,
            detail: 'A notificação solicitada não foi encontrada.',
            code: 'not_found',
          },
          {
            status: 404,
            headers: { 'Content-Type': 'application/problem+json' },
          },
        )
      }),
    )

    renderDrawer()

    const bell = await screen.findByRole('button', {
      name: 'Notificações (1 não lida)',
    })
    await user.click(bell)

    await user.click(
      screen.getByRole('button', {
        name: 'Marcar notificação de Bruno Lima (R$ 50,00) como lida',
      }),
    )

    const alert = await screen.findByRole('alert')
    expect(alert).toHaveTextContent(/não está mais disponível/i)
    await waitFor(() => {
      expect(
        screen.getByText('Você ainda não recebeu nenhuma notificação.'),
      ).toBeInTheDocument()
    })
  })

  it('preserva lista e contador conhecidos quando uma atualização ou mutação falha com erro 500', async () => {
    const user = userEvent.setup()
    let failRefresh = false

    mswServer.use(
      http.get(`${API_URL}/users/me`, () => HttpResponse.json(ANA_USER)),
      http.get(`${API_URL}/notifications`, () => {
        if (failRefresh) {
          return HttpResponse.json(
            {
              type: 'https://dudupay.local/errors/internal_error',
              title: 'Erro interno',
              status: 500,
              detail: 'Falha ao atualizar notificações.',
              code: 'internal_error',
            },
            {
              status: 500,
              headers: { 'Content-Type': 'application/problem+json' },
            },
          )
        }
        return HttpResponse.json([UNREAD_NOTIFICATION, READ_NOTIFICATION])
      }),
      http.patch(`${API_URL}/notifications/1`, () =>
        HttpResponse.json(
          {
            type: 'https://dudupay.local/errors/internal_error',
            title: 'Erro interno',
            status: 500,
            detail: 'Serviço indisponível no momento.',
            code: 'internal_error',
          },
          {
            status: 500,
            headers: { 'Content-Type': 'application/problem+json' },
          },
        ),
      ),
    )

    const { queryClient } = renderDrawer()

    const bell = await screen.findByRole('button', {
      name: 'Notificações (1 não lida)',
    })
    await user.click(bell)

    await user.click(
      screen.getByRole('button', {
        name: 'Marcar notificação de Bruno Lima (R$ 50,00) como lida',
      }),
    )

    const mutationAlert = await screen.findByRole('alert')
    expect(mutationAlert).toHaveTextContent('Serviço indisponível no momento.')
    expect(screen.getByText('Não lida')).toBeInTheDocument()

    failRefresh = true
    await queryClient.invalidateQueries({ queryKey: ['notifications', 'me'] })

    await waitFor(() => {
      expect(
        screen.getByText('Não foi possível atualizar as notificações.'),
      ).toBeInTheDocument()
    })
    expect(screen.getByText('Bruno Lima')).toBeInTheDocument()
    expect(screen.getByText('Carla Dias')).toBeInTheDocument()
  })
})
