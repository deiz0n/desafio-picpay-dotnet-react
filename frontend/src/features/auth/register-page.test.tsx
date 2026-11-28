import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { http, HttpResponse } from 'msw'
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom'
import { describe, expect, it } from 'vitest'
import { AppProviders } from '@/app/providers'
import { getApiBaseUrl } from '@/shared/api/http-client'
import { createAppQueryClient } from '@/shared/api/query-client'
import { mswServer } from '@/test/msw'
import type { LoginLocationState } from './login-page'
import { RegisterPage } from './register-page'

const API_URL = getApiBaseUrl()
const SAMPLE_SECRET = `${'p'.repeat(5)}${'8'.repeat(4)}`

function LoginProbe() {
  const location = useLocation()
  const state = (location.state as LoginLocationState | null) ?? null
  return (
    <div>
      <h2>Entrar</h2>
      <span data-testid="registered-email">{state?.registeredEmail ?? ''}</span>
      <span data-testid="welcome-bonus">
        {state?.showWelcomeBonus ? 'sim' : 'nao'}
      </span>
    </div>
  )
}

function renderRegister() {
  const queryClient = createAppQueryClient({ retry: false })
  return render(
    <AppProviders queryClient={queryClient}>
      <MemoryRouter initialEntries={['/cadastro']}>
        <Routes>
          <Route path="/cadastro" element={<RegisterPage />} />
          <Route path="/login" element={<LoginProbe />} />
        </Routes>
      </MemoryRouter>
    </AppProviders>,
  )
}

describe('RegisterPage', () => {
  it('aplica máscara de CPF/CNPJ conforme o tipo selecionado, envia apenas dígitos para POST /users e redireciona para /login', async () => {
    const user = userEvent.setup()
    let submittedBody: Record<string, unknown> | null = null

    mswServer.use(
      http.post(`${API_URL}/users`, async ({ request }) => {
        submittedBody = (await request.json()) as Record<string, unknown>
        return HttpResponse.json(
          {
            id: 6,
            name: 'Padaria Central',
            document: '11222333000181',
            email: 'padaria.central@dudupay.test',
            type: 'merchant',
          },
          { status: 201 },
        )
      }),
    )

    renderRegister()

    expect(screen.getByLabelText('CPF')).toBeInTheDocument()

    await user.click(screen.getByRole('radio', { name: /Lojista \(CNPJ\)/ }))
    const cnpjInput = screen.getByLabelText('CNPJ')

    await user.type(
      screen.getByLabelText('Nome completo'),
      '  Padaria Central  ',
    )
    await user.type(cnpjInput, '11222333000181')
    expect(cnpjInput).toHaveValue('11.222.333/0001-81')

    await user.type(
      screen.getByLabelText('E-mail'),
      '  Padaria.Central@DuduPay.Test  ',
    )
    await user.type(screen.getByLabelText('Senha'), SAMPLE_SECRET)
    await user.type(screen.getByLabelText('Confirmar senha'), SAMPLE_SECRET)

    await user.click(screen.getByRole('button', { name: 'Criar conta' }))

    await waitFor(() => {
      expect(
        screen.getByRole('heading', { name: 'Entrar', level: 2 }),
      ).toBeInTheDocument()
    })

    expect(submittedBody).toMatchObject({
      name: 'Padaria Central',
      document: '11222333000181',
      email: 'padaria.central@dudupay.test',
      type: 'merchant',
    })
    expect(screen.getByTestId('registered-email')).toHaveTextContent(
      'padaria.central@dudupay.test',
    )
    expect(screen.getByTestId('welcome-bonus')).toHaveTextContent('sim')
  })

  it('rejeita CPF inválido e confirmação de senha divergente no cliente com aria-describedby', async () => {
    const user = userEvent.setup()
    renderRegister()

    await user.type(screen.getByLabelText('Nome completo'), 'Maria Silva')
    await user.type(screen.getByLabelText('CPF'), '11111111111')
    await user.type(screen.getByLabelText('E-mail'), 'maria@dudupay.test')
    await user.type(screen.getByLabelText('Senha'), SAMPLE_SECRET)
    await user.type(
      screen.getByLabelText('Confirmar senha'),
      `${SAMPLE_SECRET}x`,
    )

    await user.click(screen.getByRole('button', { name: 'Criar conta' }))

    const cpfInput = screen.getByLabelText('CPF')
    const confirmInput = screen.getByLabelText('Confirmar senha')

    await waitFor(() => {
      expect(cpfInput).toHaveAttribute('aria-invalid', 'true')
    })
    expect(confirmInput).toHaveAttribute('aria-invalid', 'true')

    const cpfErrorId = cpfInput.getAttribute('aria-describedby')
    expect(document.getElementById(cpfErrorId!)).toHaveTextContent(
      'CPF inválido.',
    )

    const confirmErrorId = confirmInput.getAttribute('aria-describedby')
    expect(document.getElementById(confirmErrorId!)).toHaveTextContent(
      'As senhas não conferem.',
    )
  })

  it('liga 409 email_taken, 409 document_taken e 422 validation_error aos campos correspondentes', async () => {
    const user = userEvent.setup()

    mswServer.use(
      http.post(`${API_URL}/users`, () =>
        HttpResponse.json(
          {
            type: 'https://dudupay.local/errors/email_taken',
            title: 'E-mail já cadastrado',
            status: 409,
            detail: 'Já existe uma conta cadastrada com este e-mail.',
            code: 'email_taken',
            errors: [
              { field: 'email', message: 'Este e-mail já está em uso.' },
            ],
          },
          {
            status: 409,
            headers: { 'Content-Type': 'application/problem+json' },
          },
        ),
      ),
    )

    const { unmount } = renderRegister()

    await user.type(screen.getByLabelText('Nome completo'), 'Ana Nova')
    await user.type(screen.getByLabelText('CPF'), '52998224725')
    await user.type(screen.getByLabelText('E-mail'), 'ana@dudupay.test')
    await user.type(screen.getByLabelText('Senha'), SAMPLE_SECRET)
    await user.type(screen.getByLabelText('Confirmar senha'), SAMPLE_SECRET)
    await user.click(screen.getByRole('button', { name: 'Criar conta' }))

    const emailInput = screen.getByLabelText('E-mail')
    await waitFor(() => {
      expect(emailInput).toHaveAttribute('aria-invalid', 'true')
    })
    expect(
      document.getElementById(emailInput.getAttribute('aria-describedby')!),
    ).toHaveTextContent('Este e-mail já está em uso.')

    unmount()

    mswServer.use(
      http.post(`${API_URL}/users`, () =>
        HttpResponse.json(
          {
            type: 'https://dudupay.local/errors/document_taken',
            title: 'Documento já cadastrado',
            status: 409,
            detail: 'Já existe uma conta cadastrada com este documento.',
            code: 'document_taken',
            errors: [
              { field: 'document', message: 'Este documento já está em uso.' },
            ],
          },
          {
            status: 409,
            headers: { 'Content-Type': 'application/problem+json' },
          },
        ),
      ),
    )

    const secondRender = renderRegister()
    await user.type(screen.getByLabelText('Nome completo'), 'Ana Nova')
    await user.type(screen.getByLabelText('CPF'), '52998224725')
    await user.type(screen.getByLabelText('E-mail'), 'outra@dudupay.test')
    await user.type(screen.getByLabelText('Senha'), SAMPLE_SECRET)
    await user.type(screen.getByLabelText('Confirmar senha'), SAMPLE_SECRET)
    await user.click(screen.getByRole('button', { name: 'Criar conta' }))

    const cpfInput = screen.getByLabelText('CPF')
    await waitFor(() => {
      expect(cpfInput).toHaveAttribute('aria-invalid', 'true')
    })
    expect(
      document.getElementById(cpfInput.getAttribute('aria-describedby')!),
    ).toHaveTextContent('Este documento já está em uso.')

    secondRender.unmount()

    mswServer.use(
      http.post(`${API_URL}/users`, () =>
        HttpResponse.json(
          {
            type: 'https://dudupay.local/errors/validation_error',
            title: 'Dados inválidos',
            status: 422,
            detail: 'Um ou mais campos estão inválidos.',
            code: 'validation_error',
            errors: [{ field: 'nome', message: 'Nome inválido no servidor.' }],
          },
          {
            status: 422,
            headers: { 'Content-Type': 'application/problem+json' },
          },
        ),
      ),
    )

    renderRegister()
    await user.type(screen.getByLabelText('Nome completo'), 'Ana Nova')
    await user.type(screen.getByLabelText('CPF'), '52998224725')
    await user.type(screen.getByLabelText('E-mail'), 'outra@dudupay.test')
    await user.type(screen.getByLabelText('Senha'), SAMPLE_SECRET)
    await user.type(screen.getByLabelText('Confirmar senha'), SAMPLE_SECRET)
    await user.click(screen.getByRole('button', { name: 'Criar conta' }))

    const nameInput = screen.getByLabelText('Nome completo')
    await waitFor(() => {
      expect(nameInput).toHaveAttribute('aria-invalid', 'true')
    })
    expect(
      document.getElementById(nameInput.getAttribute('aria-describedby')!),
    ).toHaveTextContent('Nome inválido no servidor.')
  })
})
