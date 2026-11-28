import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { http, HttpResponse } from 'msw'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { beforeEach, describe, expect, it } from 'vitest'
import { AppProviders } from '@/app/providers'
import { getApiBaseUrl } from '@/shared/api/http-client'
import { createAppQueryClient } from '@/shared/api/query-client'
import { setToken } from '@/shared/api/token-storage'
import { mswServer } from '@/test/msw'
import { TransferPage } from './transfer-page'

const API_URL = getApiBaseUrl()
const ANA = {
  id: 1,
  name: 'Ana Souza',
  email: 'ana@dudupay.test',
  document: '52998224725',
  type: 'common',
}
const BRUNO = { id: 2, name: 'Bruno Lima', type: 'common' }
const PADARIA = { id: 4, name: 'Padaria do Zé', type: 'merchant' }
const TRANSFER = {
  id: 9,
  value: 10.5,
  payer: 1,
  payee: 2,
  createdAt: '2026-11-28T12:00:00.000Z',
}
const normalizer = (text: string) => text.replace(/\u00a0/g, ' ').trim()

function renderTransfer() {
  const queryClient = createAppQueryClient({ retry: false })
  return render(
    <AppProviders queryClient={queryClient}>
      <MemoryRouter initialEntries={['/transferir']}>
        <Routes>
          <Route path="/transferir" element={<TransferPage />} />
          <Route path="/" element={<h2>Dashboard de teste</h2>} />
        </Routes>
      </MemoryRouter>
    </AppProviders>,
  )
}

async function reviewTransfer(
  user: ReturnType<typeof userEvent.setup>,
  search = 'bruno@dudupay.test',
) {
  await user.type(
    screen.getByLabelText('E-mail, CPF ou CNPJ do destinatário'),
    search,
  )
  await user.click(screen.getByRole('button', { name: 'Buscar destinatário' }))
  await screen.findByText(search.includes('@') ? BRUNO.name : PADARIA.name)
  await user.type(screen.getByLabelText('Valor (R$)'), '10,50')
  await user.click(
    screen.getByRole('button', { name: 'Revisar transferência' }),
  )
  await screen.findByRole('heading', { name: 'Revisar transferência' })
}

describe('TransferPage', () => {
  beforeEach(() => {
    setToken('mock-token-1')
    mswServer.use(
      http.get(`${API_URL}/users/me`, () => HttpResponse.json(ANA)),
      http.get(`${API_URL}/users`, ({ request }) => {
        const search = new URL(request.url).searchParams.get('search')
        return HttpResponse.json(
          search === '11222333000181' ? [PADARIA] : [BRUNO],
        )
      }),
      http.post(`${API_URL}/transfer`, () =>
        HttpResponse.json(TRANSFER, { status: 201 }),
      ),
    )
  })

  it('busca destinatário, revisa sem enviar, permite voltar e confirma com payer da sessão', async () => {
    const user = userEvent.setup()
    let requests = 0
    mswServer.use(
      http.post(`${API_URL}/transfer`, async ({ request }) => {
        requests++
        expect(await request.json()).toEqual({
          value: 10.5,
          payer: 1,
          payee: 2,
        })
        return HttpResponse.json(TRANSFER, { status: 201 })
      }),
    )
    renderTransfer()
    await reviewTransfer(user)
    expect(requests).toBe(0)
    expect(
      screen.getByRole('heading', { name: 'Revisar transferência' }),
    ).toHaveFocus()
    expect(screen.getByText('− R$ 10,50', { normalizer })).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Voltar e editar' }))
    expect(screen.getByLabelText('Valor (R$)')).toHaveValue('10,50')
    expect(screen.getByText(BRUNO.name)).toBeInTheDocument()
    await user.click(
      screen.getByRole('button', { name: 'Revisar transferência' }),
    )
    await user.click(
      screen.getByRole('button', { name: 'Confirmar transferência' }),
    )
    const title = await screen.findByRole('heading', {
      name: 'Transferência realizada!',
    })
    expect(title).toHaveFocus()
    expect(requests).toBe(1)
    expect(
      screen.queryByRole('button', { name: 'Confirmar transferência' }),
    ).not.toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Ver dashboard' })).toHaveAttribute(
      'href',
      '/',
    )
    await user.click(screen.getByRole('button', { name: 'Nova transferência' }))
    expect(screen.getByLabelText('Valor (R$)')).toHaveValue('')
    expect(
      screen.getByLabelText('E-mail, CPF ou CNPJ do destinatário'),
    ).toHaveValue('')
    expect(screen.queryByText(BRUNO.name)).not.toBeInTheDocument()
  })

  it('permite buscar lojista por CNPJ com máscara e revisa o nome e o tipo', async () => {
    const user = userEvent.setup()
    renderTransfer()
    await reviewTransfer(user, '11.222.333/0001-81')
    expect(screen.getByText(PADARIA.name)).toBeInTheDocument()
    expect(screen.getByText('Lojista')).toBeInTheDocument()
  })

  it('valida campos antes de buscar ou revisar e associa os erros aos inputs', async () => {
    const user = userEvent.setup()
    let searches = 0
    mswServer.use(
      http.get(`${API_URL}/users`, () => {
        searches++
        return HttpResponse.json([])
      }),
    )
    renderTransfer()
    await user.click(
      screen.getByRole('button', { name: 'Buscar destinatário' }),
    )
    await user.type(screen.getByLabelText('Valor (R$)'), '0,001')
    await user.click(
      screen.getByRole('button', { name: 'Revisar transferência' }),
    )
    const recipient = screen.getByLabelText(
      'E-mail, CPF ou CNPJ do destinatário',
    )
    const amount = screen.getByLabelText('Valor (R$)')
    await waitFor(() => expect(amount).toHaveAttribute('aria-invalid', 'true'))
    expect(recipient).toHaveAttribute('aria-invalid', 'true')
    expect(recipient).toHaveAccessibleDescription(/Informe o e-mail completo/)
    expect(amount).toHaveAccessibleDescription(/até duas casas decimais/)
    expect(searches).toBe(0)
    expect(
      screen.queryByRole('button', { name: 'Confirmar transferência' }),
    ).not.toBeInTheDocument()
  })

  it('não permite revisar sem concluir uma busca e informa quando não encontra destinatário', async () => {
    const user = userEvent.setup()
    mswServer.use(http.get(`${API_URL}/users`, () => HttpResponse.json([])))
    renderTransfer()
    await user.type(
      screen.getByLabelText('E-mail, CPF ou CNPJ do destinatário'),
      'ausente@dudupay.test',
    )
    await user.type(screen.getByLabelText('Valor (R$)'), '10')
    await user.click(
      screen.getByRole('button', { name: 'Revisar transferência' }),
    )
    expect(
      await screen.findByText('Busque um destinatário antes de continuar.'),
    ).toBeInTheDocument()
    await user.click(
      screen.getByRole('button', { name: 'Buscar destinatário' }),
    )
    expect(
      await screen.findByText(
        'Nenhum destinatário encontrado para essa busca.',
      ),
    ).toBeInTheDocument()
    await user.click(
      screen.getByRole('button', { name: 'Revisar transferência' }),
    )
    expect(
      screen.getByRole('heading', { name: 'Transferir' }),
    ).toBeInTheDocument()
  })

  it('exibe erro de busca e permite consultar novamente o mesmo destinatário', async () => {
    const user = userEvent.setup()
    let shouldFail = true
    mswServer.use(
      http.get(`${API_URL}/users`, () =>
        shouldFail ? HttpResponse.error() : HttpResponse.json([BRUNO]),
      ),
    )
    renderTransfer()
    await user.type(
      screen.getByLabelText('E-mail, CPF ou CNPJ do destinatário'),
      'bruno@dudupay.test',
    )
    await user.click(
      screen.getByRole('button', { name: 'Buscar destinatário' }),
    )
    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Não foi possível buscar o destinatário.',
    )
    shouldFail = false
    await user.click(
      screen.getByRole('button', { name: 'Buscar destinatário' }),
    )
    expect(await screen.findByText(BRUNO.name)).toBeInTheDocument()
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
  })

  it('descarta seleção e resposta atrasada quando o usuário altera a busca', async () => {
    const user = userEvent.setup()
    let releaseOldSearch = () => {}
    let started = false
    const pending = new Promise<void>((resolve) => {
      releaseOldSearch = resolve
    })
    mswServer.use(
      http.get(`${API_URL}/users`, async ({ request }) => {
        if (
          new URL(request.url).searchParams.get('search') ===
          'bruno@dudupay.test'
        ) {
          started = true
          await pending
          return HttpResponse.json([BRUNO])
        }
        return HttpResponse.json([PADARIA])
      }),
    )
    renderTransfer()
    const input = screen.getByLabelText('E-mail, CPF ou CNPJ do destinatário')
    await user.type(input, 'bruno@dudupay.test')
    await user.click(
      screen.getByRole('button', { name: 'Buscar destinatário' }),
    )
    await waitFor(() => expect(started).toBe(true))
    expect(screen.getByRole('status')).toHaveTextContent(
      'Buscando destinatário…',
    )
    await user.clear(input)
    await user.type(input, '11222333000181')
    await user.click(
      screen.getByRole('button', { name: 'Buscar destinatário' }),
    )
    expect(await screen.findByText(PADARIA.name)).toBeInTheDocument()
    releaseOldSearch()
    await pending
    expect(screen.queryByText(BRUNO.name)).not.toBeInTheDocument()
    await user.type(input, '0')
    expect(screen.queryByText(PADARIA.name)).not.toBeInTheDocument()
    await user.type(screen.getByLabelText('Valor (R$)'), '10')
    await user.click(
      screen.getByRole('button', { name: 'Revisar transferência' }),
    )
    expect(
      screen.queryByRole('button', { name: 'Confirmar transferência' }),
    ).not.toBeInTheDocument()
  })

  it('bloqueia cliques repetidos e edição durante o envio e não permite reenviar o sucesso', async () => {
    const user = userEvent.setup()
    let requests = 0
    let complete = () => {}
    const pending = new Promise<void>((resolve) => {
      complete = resolve
    })
    mswServer.use(
      http.post(`${API_URL}/transfer`, async () => {
        requests++
        await pending
        return HttpResponse.json(TRANSFER, { status: 201 })
      }),
    )
    renderTransfer()
    await reviewTransfer(user)
    try {
      await user.dblClick(
        screen.getByRole('button', { name: 'Confirmar transferência' }),
      )
      expect(screen.getByRole('button', { name: 'Enviando…' })).toBeDisabled()
      expect(
        screen.getByRole('button', { name: 'Voltar e editar' }),
      ).toBeDisabled()
    } finally {
      complete()
    }
    await screen.findByRole('heading', { name: 'Transferência realizada!' })
    expect(requests).toBe(1)
  })

  it.each([
    ['invalid_value', 422, 'Informe um valor maior que zero.'],
    ['same_user', 422, 'Você não pode transferir para a própria conta.'],
    ['merchant_cannot_send', 422, 'Lojistas só podem receber transferências.'],
    [
      'insufficient_balance',
      422,
      'Saldo insuficiente para esta transferência.',
    ],
    ['validation_error', 422, 'Confira os dados informados.'],
    ['user_not_found', 404, 'Pagador ou destinatário não encontrado.'],
    [
      'payer_mismatch',
      403,
      'O pagador não corresponde à sua sessão. Entre novamente.',
    ],
    ['transfer_denied', 403, 'Transferência negada pelo autorizador.'],
    [
      'authorizer_unavailable',
      503,
      'Autorizador indisponível. Tente novamente mais tarde.',
    ],
  ])(
    'mostra mensagem distinta para %s e preserva os dados do formulário',
    async (code, status, message) => {
      const user = userEvent.setup()
      mswServer.use(
        http.post(`${API_URL}/transfer`, () =>
          HttpResponse.json(
            { status, code, detail: 'Detalhe genérico' },
            { status },
          ),
        ),
      )
      renderTransfer()
      await reviewTransfer(user)
      await user.click(
        screen.getByRole('button', { name: 'Confirmar transferência' }),
      )
      expect(await screen.findByRole('alert')).toHaveTextContent(message)
      expect(screen.getByLabelText('Valor (R$)')).toHaveValue('10,50')
      expect(
        screen.getByLabelText('E-mail, CPF ou CNPJ do destinatário'),
      ).toHaveValue('bruno@dudupay.test')
      expect(
        screen.queryByRole('heading', { name: 'Transferência realizada!' }),
      ).not.toBeInTheDocument()
    },
  )

  it('associa errors do servidor aos campos value e payee', async () => {
    const user = userEvent.setup()
    mswServer.use(
      http.post(`${API_URL}/transfer`, () =>
        HttpResponse.json(
          {
            status: 422,
            code: 'validation_error',
            errors: [
              { field: 'value', message: 'Valor rejeitado no servidor.' },
              {
                field: 'payee',
                message: 'Destinatário rejeitado no servidor.',
              },
            ],
          },
          { status: 422 },
        ),
      ),
    )
    renderTransfer()
    await reviewTransfer(user)
    await user.click(
      screen.getByRole('button', { name: 'Confirmar transferência' }),
    )
    await screen.findByRole('alert')
    const amount = screen.getByLabelText('Valor (R$)')
    const recipient = screen.getByLabelText(
      'E-mail, CPF ou CNPJ do destinatário',
    )
    expect(amount).toHaveAttribute('aria-invalid', 'true')
    expect(amount).toHaveAccessibleDescription(/Valor rejeitado no servidor/)
    expect(recipient).toHaveAttribute('aria-invalid', 'true')
    expect(recipient).toHaveAccessibleDescription(
      /Destinatário rejeitado no servidor/,
    )
  })

  it.each(['network', 'server'])(
    'não repete envio em falha %s e orienta consultar o extrato',
    async (mode) => {
      const user = userEvent.setup()
      let requests = 0
      mswServer.use(
        http.post(`${API_URL}/transfer`, () => {
          requests++
          return mode === 'network'
            ? HttpResponse.error()
            : new HttpResponse(null, { status: 500 })
        }),
      )
      renderTransfer()
      await reviewTransfer(user)
      await user.click(
        screen.getByRole('button', { name: 'Confirmar transferência' }),
      )
      expect(await screen.findByRole('alert')).toHaveTextContent(
        'Consulte o extrato antes de tentar novamente.',
      )
      expect(requests).toBe(1)
    },
  )
})
