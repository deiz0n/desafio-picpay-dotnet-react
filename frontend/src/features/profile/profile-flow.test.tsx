import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { http, HttpResponse } from 'msw'
import { MemoryRouter, useLocation } from 'react-router-dom'
import { beforeEach, describe, expect, it } from 'vitest'
import { AppProviders } from '@/app/providers'
import { AppRoutes } from '@/app/router'
import type { AuthUser } from '@/features/auth/types'
import { getApiBaseUrl } from '@/shared/api/http-client'
import { createAppQueryClient } from '@/shared/api/query-client'
import { getToken, setToken } from '@/shared/api/token-storage'
import { dashboardHandlers } from '@/test/dashboard-handlers'
import { mswServer } from '@/test/msw'

const API_URL = getApiBaseUrl()
const ANA: AuthUser = {
  id: 1,
  name: 'Ana Souza',
  email: 'ana@dudupay.test',
  document: '52998224725',
  type: 'common',
}
const MERCHANT: AuthUser = {
  id: 4,
  name: 'Padaria do Zé',
  email: 'padaria@dudupay.test',
  document: '11222333000181',
  type: 'merchant',
}
const NEW_PASSWORD = 'nova-chave-2026'
const OLD_PASSWORD = 'senha-anterior'

// O shell tem duas navegações (cabeçalho e barra inferior) e o jsdom não
// aplica media queries: os links existem em dobro, então miramos a principal.
const principalNav = () => screen.getByRole('navigation', { name: 'Principal' })

function RouteProbe() {
  const { pathname, state } = useLocation()
  return (
    <p data-testid="route">
      {pathname}|{(state as { from?: string } | null)?.from ?? ''}
    </p>
  )
}

function renderAt(path: string) {
  const queryClient = createAppQueryClient({ retry: false })
  return render(
    <AppProviders queryClient={queryClient}>
      <MemoryRouter initialEntries={[path]}>
        <AppRoutes />
        <RouteProbe />
      </MemoryRouter>
    </AppProviders>,
  )
}

async function fillPassword(user: ReturnType<typeof userEvent.setup>) {
  await user.type(await screen.findByLabelText('Senha atual'), OLD_PASSWORD)
  await user.type(screen.getByLabelText('Nova senha'), NEW_PASSWORD)
  await user.type(screen.getByLabelText('Confirmar nova senha'), NEW_PASSWORD)
}

describe('fluxo integrado do perfil', () => {
  beforeEach(() => {
    setToken('mock-token-1')
    mswServer.use(
      ...dashboardHandlers,
      http.get(`${API_URL}/users/me`, () => HttpResponse.json(ANA)),
    )
  })

  it.each([ANA, MERCHANT])(
    'salva o perfil $type, atualiza o cabeçalho e recupera os dados ao revisitar e recarregar a sessão',
    async (account) => {
      const user = userEvent.setup()
      setToken(`mock-token-${account.id}`)
      let saved = { ...account }
      let reads = 0
      mswServer.use(
        http.get(`${API_URL}/users/me`, () => {
          reads++
          return HttpResponse.json(saved)
        }),
        http.patch(`${API_URL}/users/me`, async ({ request }) => {
          expect(request.headers.get('authorization')).toBe(
            `Bearer mock-token-${account.id}`,
          )
          const patch = (await request.json()) as {
            name: string
            email: string
          }
          expect(patch).toEqual({
            name: 'Nome atualizado',
            email: `novo${account.id}@dudupay.test`,
          })
          saved = { ...saved, ...patch }
          return HttpResponse.json(saved)
        }),
      )
      const first = renderAt('/')
      await user.click(
        within(
          await screen.findByRole('navigation', { name: 'Principal' }),
        ).getByRole('link', { name: 'Perfil' }),
      )
      const name = await screen.findByLabelText('Nome completo')
      await user.clear(name)
      await user.type(name, ' Nome atualizado ')
      const email = screen.getByLabelText('E-mail')
      await user.clear(email)
      await user.type(email, ` NOVO${account.id}@DUDUPAY.TEST `)
      await user.click(screen.getByRole('button', { name: 'Salvar dados' }))
      expect(await screen.findByRole('status')).toHaveTextContent(
        'Dados atualizados com sucesso.',
      )
      expect(
        within(screen.getByRole('banner')).getByRole('button', {
          name: 'Abrir menu da conta de Nome atualizado',
        }),
      ).toBeInTheDocument()
      expect(reads).toBe(1)
      await user.click(
        within(principalNav()).getByRole('link', { name: 'Início' }),
      )
      await user.click(
        within(principalNav()).getByRole('link', { name: 'Perfil' }),
      )
      expect(await screen.findByLabelText('Nome completo')).toHaveValue(
        'Nome atualizado',
      )
      expect(screen.getByLabelText('E-mail')).toHaveValue(
        `novo${account.id}@dudupay.test`,
      )
      first.unmount()
      renderAt('/perfil')
      expect(await screen.findByLabelText('Nome completo')).toHaveValue(
        'Nome atualizado',
      )
      expect(screen.getByLabelText('E-mail')).toHaveValue(
        `novo${account.id}@dudupay.test`,
      )
      expect(reads).toBe(2)
      expect(
        within(screen.getByRole('banner')).getByRole('button', {
          name: 'Abrir menu da conta de Nome atualizado',
        }),
      ).toBeInTheDocument()
    },
  )

  it('troca a senha mantendo a sessão e, após sair, autentica com a nova senha e retorna ao perfil', async () => {
    const user = userEvent.setup()
    let savedPassword = OLD_PASSWORD
    mswServer.use(
      http.patch(`${API_URL}/users/me`, async ({ request }) => {
        const patch = (await request.json()) as {
          password: string
          currentPassword: string
        }
        expect(patch).toEqual({
          currentPassword: OLD_PASSWORD,
          password: NEW_PASSWORD,
        })
        savedPassword = patch.password
        return HttpResponse.json(ANA)
      }),
      http.post(`${API_URL}/auth/login`, async ({ request }) => {
        const credentials = (await request.json()) as {
          email: string
          password: string
        }
        expect(credentials.email).toBe(ANA.email)
        if (credentials.password !== savedPassword)
          return HttpResponse.json(
            { status: 401, code: 'invalid_credentials' },
            { status: 401 },
          )
        return HttpResponse.json({ token: 'mock-token-1', user: ANA })
      }),
    )
    renderAt('/perfil')
    await fillPassword(user)
    await user.click(screen.getByRole('button', { name: 'Alterar senha' }))
    expect(await screen.findByRole('status')).toHaveTextContent(
      'Senha alterada com sucesso.',
    )
    expect(getToken()).toBe('mock-token-1')
    expect(screen.getByLabelText('Senha atual')).toHaveValue('')
    expect(screen.getByLabelText('Nova senha')).toHaveValue('')
    expect(screen.getByLabelText('Confirmar nova senha')).toHaveValue('')
    await user.click(
      screen.getByRole('button', { name: /^Abrir menu da conta de / }),
    )
    await user.click(await screen.findByRole('menuitem', { name: 'Sair' }))
    await screen.findByRole('heading', { name: 'Entrar' })
    await user.type(screen.getByLabelText('E-mail'), ANA.email)
    await user.type(screen.getByLabelText('Senha'), OLD_PASSWORD)
    await user.click(screen.getByRole('button', { name: 'Entrar' }))
    expect(await screen.findByRole('alert')).toHaveTextContent(
      'E-mail ou senha incorretos.',
    )
    await user.clear(screen.getByLabelText('Senha'))
    await user.type(screen.getByLabelText('Senha'), NEW_PASSWORD)
    await user.click(screen.getByRole('button', { name: 'Entrar' }))
    expect(await screen.findByLabelText('Nome completo')).toHaveValue(ANA.name)
    expect(screen.getByTestId('route')).toHaveTextContent('/perfil|')
    expect(getToken()).toBe('mock-token-1')
    expect(screen.getByLabelText('Nova senha')).toHaveValue('')
  })

  it.each(['details', 'password'])(
    'encerra a sessão e vai ao login quando o PATCH de %s retorna 401',
    async (operation) => {
      const user = userEvent.setup()
      mswServer.use(
        http.patch(`${API_URL}/users/me`, () =>
          HttpResponse.json(
            { status: 401, code: 'unauthorized' },
            { status: 401 },
          ),
        ),
      )
      renderAt('/perfil')
      if (operation === 'details') {
        const name = await screen.findByLabelText('Nome completo')
        await user.clear(name)
        await user.type(name, 'Ana Paula')
      } else {
        await fillPassword(user)
      }
      await user.click(
        screen.getByRole('button', {
          name: operation === 'details' ? 'Salvar dados' : 'Alterar senha',
        }),
      )
      await screen.findByRole('heading', { name: 'Entrar' })
      expect(getToken()).toBeNull()
      expect(screen.getByTestId('route')).toHaveTextContent('/login|/perfil')
      expect(screen.queryByLabelText('Nova senha')).not.toBeInTheDocument()
      expect(
        screen.queryByRole('button', { name: 'Salvar dados' }),
      ).not.toBeInTheDocument()
    },
  )
})
