import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { http, HttpResponse } from 'msw'
import { MemoryRouter } from 'react-router-dom'
import { beforeEach, describe, expect, it } from 'vitest'
import { AppProviders } from '@/app/providers'
import { getApiBaseUrl } from '@/shared/api/http-client'
import { createAppQueryClient } from '@/shared/api/query-client'
import { setToken } from '@/shared/api/token-storage'
import { mswServer } from '@/test/msw'
import { ProfilePage } from './profile-page'

const API_URL = getApiBaseUrl()
const ANA = {
  id: 1,
  name: 'Ana Souza',
  email: 'ana@dudupay.test',
  document: '52998224725',
  type: 'common',
}
const MERCHANT = {
  id: 4,
  name: 'Padaria do Zé',
  email: 'padaria@dudupay.test',
  document: '11222333000181',
  type: 'merchant',
}
const NEW_PASSWORD = 'nova-chave-2026'

function renderProfile() {
  const queryClient = createAppQueryClient({ retry: false })
  return render(
    <AppProviders queryClient={queryClient}>
      <MemoryRouter initialEntries={['/perfil']}>
        <ProfilePage />
      </MemoryRouter>
    </AppProviders>,
  )
}

async function changeName(
  user: ReturnType<typeof userEvent.setup>,
  name = 'Ana Paula',
) {
  const input = await screen.findByLabelText('Nome completo')
  await user.clear(input)
  if (name) await user.type(input, name)
}

async function fillPassword(
  user: ReturnType<typeof userEvent.setup>,
  password = NEW_PASSWORD,
) {
  await user.type(await screen.findByLabelText('Senha atual'), 'senha-atual')
  await user.type(screen.getByLabelText('Nova senha'), password)
  await user.type(screen.getByLabelText('Confirmar nova senha'), password)
}

describe('ProfilePage', () => {
  beforeEach(() => {
    setToken('mock-token-1')
    mswServer.use(http.get(`${API_URL}/users/me`, () => HttpResponse.json(ANA)))
  })

  it.each([
    {
      account: ANA,
      label: 'CPF',
      masked: '529.982.247-25',
      typeLabel: 'Comum',
    },
    {
      account: MERCHANT,
      label: 'CNPJ',
      masked: '11.222.333/0001-81',
      typeLabel: 'Lojista',
    },
  ])(
    'preenche os dados de $typeLabel e mantém documento/tipo somente leitura',
    async ({ account, label, masked, typeLabel }) => {
      const user = userEvent.setup()
      mswServer.use(
        http.get(`${API_URL}/users/me`, () => HttpResponse.json(account)),
      )
      renderProfile()
      expect(await screen.findByLabelText('Nome completo')).toHaveValue(
        account.name,
      )
      expect(screen.getByLabelText('E-mail')).toHaveValue(account.email)
      const document = screen.getByLabelText(label)
      const type = screen.getByLabelText('Tipo de conta')
      expect(document).toHaveValue(masked)
      expect(document).toHaveAttribute('readonly')
      expect(type).toHaveValue(typeLabel)
      expect(type).toHaveAttribute('readonly')
      await user.type(document, '999')
      await user.type(type, 'Outro')
      expect(document).toHaveValue(masked)
      expect(type).toHaveValue(typeLabel)
    },
  )

  it('salva somente o nome alterado sem exigir senha e redefine o estado sem alterações', async () => {
    const user = userEvent.setup()
    let body: unknown
    mswServer.use(
      http.patch(`${API_URL}/users/me`, async ({ request }) => {
        body = await request.json()
        return HttpResponse.json({ ...ANA, name: 'Ana Paula' })
      }),
    )
    renderProfile()
    await changeName(user, ' Ana Paula ')
    await user.click(screen.getByRole('button', { name: 'Salvar dados' }))
    expect(await screen.findByRole('status')).toHaveTextContent(
      'Dados atualizados com sucesso.',
    )
    expect(body).toEqual({ name: 'Ana Paula' })
    expect(screen.getByLabelText('Nome completo')).toHaveValue('Ana Paula')
    expect(screen.getByRole('button', { name: 'Salvar dados' })).toBeDisabled()
  })

  it('normaliza e-mail alterado e não envia o nome sem mudanças', async () => {
    const user = userEvent.setup()
    let body: unknown
    mswServer.use(
      http.patch(`${API_URL}/users/me`, async ({ request }) => {
        body = await request.json()
        return HttpResponse.json({ ...ANA, email: 'nova@dudupay.test' })
      }),
    )
    renderProfile()
    const email = await screen.findByLabelText('E-mail')
    await user.clear(email)
    await user.type(email, ' NOVA@DUDUPAY.TEST ')
    await user.click(screen.getByRole('button', { name: 'Salvar dados' }))
    await screen.findByRole('status')
    expect(body).toEqual({ email: 'nova@dudupay.test' })
    expect(email).toHaveValue('nova@dudupay.test')
  })

  it('evita submissão sem alterações efetivas após normalizar espaços e caixa do e-mail', async () => {
    const user = userEvent.setup()
    let requests = 0
    mswServer.use(
      http.patch(`${API_URL}/users/me`, () => {
        requests++
        return HttpResponse.json(ANA)
      }),
    )
    renderProfile()
    await screen.findByLabelText('Nome completo')
    expect(screen.getByRole('button', { name: 'Salvar dados' })).toBeDisabled()
    await changeName(user, ' Ana Souza ')
    const email = screen.getByLabelText('E-mail')
    await user.clear(email)
    await user.type(email, ' ANA@DUDUPAY.TEST ')
    expect(screen.getByRole('button', { name: 'Salvar dados' })).toBeDisabled()
    expect(requests).toBe(0)
  })

  it('valida nome e e-mail e associa erros aos campos antes do PATCH', async () => {
    const user = userEvent.setup()
    let requests = 0
    mswServer.use(
      http.patch(`${API_URL}/users/me`, () => {
        requests++
        return HttpResponse.json(ANA)
      }),
    )
    renderProfile()
    await changeName(user, '')
    const email = screen.getByLabelText('E-mail')
    await user.clear(email)
    await user.type(email, 'invalido')
    await user.click(screen.getByRole('button', { name: 'Salvar dados' }))
    const name = screen.getByLabelText('Nome completo')
    await waitFor(() => expect(name).toHaveAttribute('aria-invalid', 'true'))
    expect(name).toHaveAccessibleDescription('Informe o nome completo.')
    expect(email).toHaveAttribute('aria-invalid', 'true')
    expect(email).toHaveAccessibleDescription('Informe um e-mail válido.')
    expect(requests).toBe(0)
  })

  it('troca senha independentemente de dados pessoais inválidos e preserva o rascunho do outro formulário', async () => {
    const user = userEvent.setup()
    let body: unknown
    mswServer.use(
      http.patch(`${API_URL}/users/me`, async ({ request }) => {
        body = await request.json()
        return HttpResponse.json(ANA)
      }),
    )
    renderProfile()
    await changeName(user, '')
    await fillPassword(user)
    await user.click(screen.getByRole('button', { name: 'Alterar senha' }))
    expect(await screen.findByRole('status')).toHaveTextContent(
      'Senha alterada com sucesso.',
    )
    expect(body).toEqual({
      currentPassword: 'senha-atual',
      password: NEW_PASSWORD,
    })
    expect(screen.getByLabelText('Senha atual')).toHaveValue('')
    expect(screen.getByLabelText('Nova senha')).toHaveValue('')
    expect(screen.getByLabelText('Confirmar nova senha')).toHaveValue('')
    expect(screen.getByLabelText('Nome completo')).toHaveValue('')
    expect(JSON.stringify(localStorage)).not.toContain(NEW_PASSWORD)
  })

  it('salva os dados sem validar nem apagar um rascunho de senha incompleto', async () => {
    const user = userEvent.setup()
    mswServer.use(
      http.patch(`${API_URL}/users/me`, () =>
        HttpResponse.json({ ...ANA, name: 'Ana Paula' }),
      ),
    )
    renderProfile()
    await changeName(user)
    await user.type(screen.getByLabelText('Nova senha'), 'curta')
    await user.click(screen.getByRole('button', { name: 'Salvar dados' }))
    expect(await screen.findByRole('status')).toHaveTextContent(
      'Dados atualizados com sucesso.',
    )
    expect(screen.getByLabelText('Nova senha')).toHaveValue('curta')
    expect(screen.getByLabelText('Nova senha')).toHaveAttribute(
      'aria-invalid',
      'false',
    )
  })

  it('valida senha atual, tamanho e confirmação antes de enviar', async () => {
    const user = userEvent.setup()
    let requests = 0
    mswServer.use(
      http.patch(`${API_URL}/users/me`, () => {
        requests++
        return HttpResponse.json(ANA)
      }),
    )
    renderProfile()
    await screen.findByLabelText('Senha atual')
    await user.type(screen.getByLabelText('Nova senha'), 'curta')
    await user.type(screen.getByLabelText('Confirmar nova senha'), 'diferente')
    await user.click(screen.getByRole('button', { name: 'Alterar senha' }))
    const current = screen.getByLabelText('Senha atual')
    await waitFor(() => expect(current).toHaveAttribute('aria-invalid', 'true'))
    expect(current).toHaveAccessibleDescription('Informe a senha atual.')
    expect(screen.getByLabelText('Nova senha')).toHaveAccessibleDescription(
      /entre 8 e 100/,
    )
    expect(
      screen.getByLabelText('Confirmar nova senha'),
    ).toHaveAccessibleDescription('As senhas não conferem.')
    expect(requests).toBe(0)
  })

  it.each(['details', 'password'])(
    'bloqueia os dois formulários durante envio de %s e impede clique duplicado',
    async (operation) => {
      const user = userEvent.setup()
      let complete = () => {}
      const pending = new Promise<void>((resolve) => {
        complete = resolve
      })
      let requests = 0
      mswServer.use(
        http.patch(`${API_URL}/users/me`, async () => {
          requests++
          await pending
          return HttpResponse.json({ ...ANA, name: 'Ana Paula' })
        }),
      )
      renderProfile()
      await changeName(user)
      await fillPassword(user)
      try {
        await user.dblClick(
          screen.getByRole('button', {
            name: operation === 'details' ? 'Salvar dados' : 'Alterar senha',
          }),
        )
        await waitFor(() => expect(requests).toBe(1))
        for (const label of [
          'Nome completo',
          'E-mail',
          'Senha atual',
          'Nova senha',
          'Confirmar nova senha',
        ]) {
          expect(screen.getByLabelText(label)).toBeDisabled()
        }
        const other = screen.getByRole('button', {
          name: operation === 'details' ? 'Alterar senha' : 'Salvar dados',
        })
        expect(other).toBeDisabled()
        await user.click(other)
        expect(requests).toBe(1)
      } finally {
        complete()
      }
      await screen.findByRole('status')
      expect(requests).toBe(1)
    },
  )

  it.each([
    {
      operation: 'details',
      status: 409,
      code: 'email_taken',
      field: 'E-mail',
      message: 'Este e-mail já está em uso.',
      errors: undefined,
    },
    {
      operation: 'password',
      status: 422,
      code: 'invalid_current_password',
      field: 'Senha atual',
      message: 'Senha atual incorreta.',
      errors: undefined,
    },
    {
      operation: 'details',
      status: 422,
      code: 'validation_error',
      field: 'Nome completo',
      message: 'Nome rejeitado pelo servidor.',
      errors: [{ field: 'name', message: 'Nome rejeitado pelo servidor.' }],
    },
    {
      operation: 'password',
      status: 422,
      code: 'validation_error',
      field: 'Nova senha',
      message: 'Senha rejeitada pelo servidor.',
      errors: [
        { field: 'password', message: 'Senha rejeitada pelo servidor.' },
      ],
    },
  ])(
    'associa $code aos campos de $operation sem mostrar sucesso',
    async ({ operation, status, code, field, message, errors }) => {
      const user = userEvent.setup()
      mswServer.use(
        http.patch(`${API_URL}/users/me`, () =>
          HttpResponse.json(
            { status, code, errors, detail: 'Detalhe genérico' },
            { status },
          ),
        ),
      )
      renderProfile()
      if (operation === 'details') await changeName(user)
      else await fillPassword(user)
      await user.click(
        screen.getByRole('button', {
          name: operation === 'details' ? 'Salvar dados' : 'Alterar senha',
        }),
      )
      const form = screen.getByRole('form', {
        name: operation === 'details' ? 'Dados pessoais' : 'Trocar senha',
      })
      await within(form).findByRole('alert')
      expect(screen.getByLabelText(field)).toHaveAttribute(
        'aria-invalid',
        'true',
      )
      expect(screen.getByLabelText(field)).toHaveAccessibleDescription(message)
      expect(within(form).queryByRole('status')).not.toBeInTheDocument()
      expect(
        screen.getByLabelText(
          operation === 'details' ? 'Nome completo' : 'Nova senha',
        ),
      ).toHaveValue(operation === 'details' ? 'Ana Paula' : NEW_PASSWORD)
    },
  )

  it.each([
    ['details', 'network'],
    ['details', 'server'],
    ['password', 'network'],
    ['password', 'server'],
  ])(
    'mostra erro geral em %s/%s e mantém dados para correção sem repetir PATCH',
    async (operation, mode) => {
      const user = userEvent.setup()
      let requests = 0
      mswServer.use(
        http.patch(`${API_URL}/users/me`, () => {
          requests++
          return mode === 'network'
            ? HttpResponse.error()
            : new HttpResponse(null, { status: 500 })
        }),
      )
      renderProfile()
      if (operation === 'details') await changeName(user)
      else await fillPassword(user)
      await user.click(
        screen.getByRole('button', {
          name: operation === 'details' ? 'Salvar dados' : 'Alterar senha',
        }),
      )
      const form = screen.getByRole('form', {
        name: operation === 'details' ? 'Dados pessoais' : 'Trocar senha',
      })
      expect(await within(form).findByRole('alert')).toHaveTextContent(
        'Não foi possível confirmar o salvamento.',
      )
      expect(within(form).queryByRole('status')).not.toBeInTheDocument()
      expect(
        screen.getByLabelText(
          operation === 'details' ? 'Nome completo' : 'Nova senha',
        ),
      ).toHaveValue(operation === 'details' ? 'Ana Paula' : NEW_PASSWORD)
      expect(requests).toBe(1)
    },
  )
})
