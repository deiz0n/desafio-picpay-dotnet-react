import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { http, HttpResponse } from 'msw'
import { MemoryRouter } from 'react-router-dom'
import { describe, expect, it } from 'vitest'
import { AppProviders } from '@/app/providers'
import { getApiBaseUrl } from '@/shared/api/http-client'
import { createAppQueryClient } from '@/shared/api/query-client'
import { getToken, setToken } from '@/shared/api/token-storage'
import { mswServer } from '@/test/msw'
import { AppHeader } from './app-header'
import { BottomNav } from './bottom-nav'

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

// O shell real tem o cabeçalho e a barra inferior; o jsdom não aplica media
// queries, então as duas navegações existem no DOM ao mesmo tempo.
function renderShell(initialPath = '/') {
  const queryClient = createAppQueryClient({ retry: false })
  return render(
    <AppProviders queryClient={queryClient}>
      <MemoryRouter initialEntries={[initialPath]}>
        <AppHeader />
        <BottomNav />
      </MemoryRouter>
    </AppProviders>,
  )
}

function mockSession(user: typeof COMMON_USER | typeof MERCHANT_USER) {
  setToken(`mock-token-${user.id}`)
  mswServer.use(
    http.get(`${API_URL}/users/me`, () => HttpResponse.json(user)),
    http.get(`${API_URL}/notifications`, () => HttpResponse.json([])),
  )
}

describe('AppHeader e BottomNav', () => {
  it('deslogado: mostra só a marca e o botão de tema, sem navegações nem menu da conta', () => {
    renderShell('/login')

    expect(
      screen.getByRole('heading', { name: 'DuduPay', level: 1 }),
    ).toBeInTheDocument()
    expect(
      screen.getByRole('button', { name: /Ativar tema (claro|escuro)/ }),
    ).toBeInTheDocument()
    expect(
      screen.queryByRole('navigation', { name: 'Principal' }),
    ).not.toBeInTheDocument()
    expect(
      screen.queryByRole('navigation', { name: 'Navegação inferior' }),
    ).not.toBeInTheDocument()
    expect(
      screen.queryByRole('button', { name: /menu da conta/i }),
    ).not.toBeInTheDocument()
    expect(
      screen.queryByRole('button', { name: /^Notificações/ }),
    ).not.toBeInTheDocument()
  })

  it('comum: navegações principal e inferior com Início, Transferir e Perfil, rota ativa marcada e menu da conta com avatar', async () => {
    const user = userEvent.setup()
    mockSession(COMMON_USER)

    renderShell('/')

    const principal = await screen.findByRole('navigation', {
      name: 'Principal',
    })
    const inferior = screen.getByRole('navigation', {
      name: 'Navegação inferior',
    })

    for (const nav of [principal, inferior]) {
      const inicio = within(nav).getByRole('link', { name: 'Início' })
      expect(inicio).toHaveAttribute('href', '/')
      expect(inicio).toHaveAttribute('aria-current', 'page')
      expect(
        within(nav).getByRole('link', { name: 'Transferir' }),
      ).toHaveAttribute('href', '/transferir')
      expect(within(nav).getByRole('link', { name: 'Perfil' })).toHaveAttribute(
        'href',
        '/perfil',
      )
    }

    expect(
      screen.getByRole('button', { name: /^Notificações/ }),
    ).toBeInTheDocument()

    const trigger = screen.getByRole('button', {
      name: 'Abrir menu da conta de Ana Souza',
    })
    expect(within(trigger).getByText('AS')).toBeInTheDocument()

    await user.click(trigger)

    const menu = await screen.findByRole('menu')
    expect(within(menu).getByText('Ana Souza')).toBeInTheDocument()
    expect(within(menu).getByText('ana@dudupay.test')).toBeInTheDocument()
    expect(within(menu).queryByText('Lojista')).not.toBeInTheDocument()
    expect(
      within(menu).getByRole('menuitem', { name: 'Perfil' }),
    ).toHaveAttribute('href', '/perfil')
    expect(
      within(menu).getByRole('menuitem', { name: 'Sair' }),
    ).toBeInTheDocument()
  })

  it('lojista: sem Transferir em nenhuma navegação, selo Lojista no menu e Sair encerra a sessão', async () => {
    const user = userEvent.setup()
    mockSession(MERCHANT_USER)

    renderShell('/perfil')

    const principal = await screen.findByRole('navigation', {
      name: 'Principal',
    })
    const inferior = screen.getByRole('navigation', {
      name: 'Navegação inferior',
    })
    for (const nav of [principal, inferior]) {
      expect(
        within(nav).queryByRole('link', { name: 'Transferir' }),
      ).not.toBeInTheDocument()
      expect(within(nav).getByRole('link', { name: 'Perfil' })).toHaveAttribute(
        'aria-current',
        'page',
      )
    }

    await user.click(
      screen.getByRole('button', {
        name: 'Abrir menu da conta de Padaria do Zé',
      }),
    )
    const menu = await screen.findByRole('menu')
    expect(within(menu).getByText('Lojista')).toBeInTheDocument()

    await user.click(within(menu).getByRole('menuitem', { name: 'Sair' }))

    await waitFor(() => {
      expect(getToken()).toBeNull()
    })
    expect(
      screen.queryByRole('navigation', { name: 'Principal' }),
    ).not.toBeInTheDocument()
    expect(
      screen.queryByRole('navigation', { name: 'Navegação inferior' }),
    ).not.toBeInTheDocument()
  })
})
