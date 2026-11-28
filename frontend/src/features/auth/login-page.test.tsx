import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { http, HttpResponse } from 'msw'
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom'
import { describe, expect, it } from 'vitest'
import { AppProviders } from '@/app/providers'
import { getApiBaseUrl } from '@/shared/api/http-client'
import { createAppQueryClient } from '@/shared/api/query-client'
import { getToken } from '@/shared/api/token-storage'
import { mswServer } from '@/test/msw'
import { LoginPage } from './login-page'

const API_URL = getApiBaseUrl()
const SAMPLE_SECRET = `${'s'.repeat(5)}${'9'.repeat(4)}`

const ANA_USER = {
  id: 1,
  name: 'Ana Souza',
  email: 'ana@dudupay.test',
  document: '52998224725',
  type: 'common' as const,
}

function DestinationProbe({ label }: { label: string }) {
  const location = useLocation()
  const state = location.state as { showWelcomeBonus?: boolean } | null
  return (
    <div>
      <h2>{label}</h2>
      <span data-testid="dest-path">{location.pathname}</span>
      <span data-testid="welcome-flag">
        {state?.showWelcomeBonus ? 'sim' : 'nao'}
      </span>
    </div>
  )
}

function renderLogin(
  initialEntry: string | { pathname: string; state?: unknown } = '/login',
) {
  const queryClient = createAppQueryClient({ retry: false })
  return render(
    <AppProviders queryClient={queryClient}>
      <MemoryRouter initialEntries={[initialEntry]}>
        <Routes>
          <Route path="/login" element={<LoginPage />} />
          <Route path="/" element={<DestinationProbe label="Início" />} />
          <Route path="/perfil" element={<DestinationProbe label="Perfil" />} />
          <Route path="/cadastro" element={<h2>Cadastro</h2>} />
        </Routes>
      </MemoryRouter>
    </AppProviders>,
  )
}

describe('LoginPage', () => {
  it('autentica com sucesso, grava sessão e redireciona para state.from', async () => {
    const user = userEvent.setup()
    mswServer.use(
      http.post(`${API_URL}/auth/login`, async ({ request }) => {
        const body = (await request.json()) as { email: string }
        expect(body.email).toBe('ana@dudupay.test')
        return HttpResponse.json({
          token: 'mock-token-1',
          user: ANA_USER,
        })
      }),
    )

    renderLogin({ pathname: '/login', state: { from: '/perfil' } })

    await user.type(screen.getByLabelText('E-mail'), '  ANA@DUDUPAY.TEST  ')
    await user.type(screen.getByLabelText('Senha'), SAMPLE_SECRET)
    await user.click(screen.getByRole('button', { name: 'Entrar' }))

    await waitFor(() => {
      expect(
        screen.getByRole('heading', { name: 'Perfil', level: 2 }),
      ).toBeInTheDocument()
    })
    expect(getToken()).toBe('mock-token-1')
  })

  it('exibe "E-mail ou senha incorretos." quando a API responde 401 invalid_credentials sem vazar qual campo errou', async () => {
    const user = userEvent.setup()
    mswServer.use(
      http.post(`${API_URL}/auth/login`, () =>
        HttpResponse.json(
          {
            type: 'https://dudupay.local/errors/invalid_credentials',
            title: 'Credenciais inválidas',
            status: 401,
            detail: 'E-mail ou senha incorretos.',
            code: 'invalid_credentials',
          },
          {
            status: 401,
            headers: { 'Content-Type': 'application/problem+json' },
          },
        ),
      ),
    )

    renderLogin('/login')

    await user.type(screen.getByLabelText('E-mail'), 'ana@dudupay.test')
    await user.type(screen.getByLabelText('Senha'), SAMPLE_SECRET)
    await user.click(screen.getByRole('button', { name: 'Entrar' }))

    const alert = await screen.findByRole('alert')
    expect(alert).toHaveTextContent('E-mail ou senha incorretos.')
    expect(getToken()).toBeNull()
  })

  it('exibe erros de validação nos campos com aria-invalid e aria-describedby antes de chamar a API', async () => {
    const user = userEvent.setup()
    renderLogin('/login')

    await user.click(screen.getByRole('button', { name: 'Entrar' }))

    const emailInput = screen.getByLabelText('E-mail')
    const passwordInput = screen.getByLabelText('Senha')

    await waitFor(() => {
      expect(emailInput).toHaveAttribute('aria-invalid', 'true')
    })
    expect(passwordInput).toHaveAttribute('aria-invalid', 'true')

    const emailErrorId = emailInput.getAttribute('aria-describedby')
    expect(emailErrorId).toBeTruthy()
    expect(document.getElementById(emailErrorId!)).toHaveTextContent(
      'Informe o seu e-mail.',
    )

    const passwordErrorId = passwordInput.getAttribute('aria-describedby')
    expect(passwordErrorId).toBeTruthy()
    expect(document.getElementById(passwordErrorId!)).toHaveTextContent(
      'Informe a sua senha.',
    )
  })

  it('pré-preenche o e-mail vindo do cadastro e encaminha showWelcomeBonus para / após logar', async () => {
    const user = userEvent.setup()
    mswServer.use(
      http.post(`${API_URL}/auth/login`, () =>
        HttpResponse.json({
          token: 'mock-token-1',
          user: ANA_USER,
        }),
      ),
    )

    renderLogin({
      pathname: '/login',
      state: { registeredEmail: 'ana@dudupay.test', showWelcomeBonus: true },
    })

    expect(screen.getByRole('status')).toHaveTextContent(
      'Conta criada com sucesso! Entre para continuar.',
    )
    expect(screen.getByLabelText('E-mail')).toHaveValue('ana@dudupay.test')

    await user.type(screen.getByLabelText('Senha'), SAMPLE_SECRET)
    await user.click(screen.getByRole('button', { name: 'Entrar' }))

    await waitFor(() => {
      expect(screen.getByTestId('dest-path').textContent).toBe('/')
    })
    expect(screen.getByTestId('welcome-flag')).toHaveTextContent('sim')
  })
})
