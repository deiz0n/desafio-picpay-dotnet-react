import { render, screen, waitFor, within } from '@testing-library/react'
import { http, HttpResponse } from 'msw'
import { describe, expect, it } from 'vitest'
import { getApiBaseUrl } from '@/shared/api/http-client'
import { setToken } from '@/shared/api/token-storage'
import { mswServer } from '@/test/msw'
import { dashboardHandlers } from '@/test/dashboard-handlers'
import App from './App'

const API_URL = getApiBaseUrl()

describe('App', () => {
  it('mostra o nome DuduPay', () => {
    render(<App />)

    expect(
      screen.getByRole('heading', { name: 'DuduPay', level: 1 }),
    ).toBeInTheDocument()
  })

  it('oferece o botão de alternar tema', () => {
    render(<App />)

    expect(
      screen.getByRole('button', { name: /Ativar tema (claro|escuro)/ }),
    ).toBeInTheDocument()
  })

  it('mostra o dashboard real e navegação autenticada na rota inicial', async () => {
    window.history.pushState({}, '', '/')
    setToken('mock-token-1')
    mswServer.use(
      ...dashboardHandlers,
      http.get(`${API_URL}/users/me`, () =>
        HttpResponse.json({
          id: 1,
          name: 'Ana Souza',
          email: 'ana@dudupay.test',
          document: '52998224725',
          type: 'common',
        }),
      ),
    )

    render(<App />)

    await waitFor(() => {
      expect(screen.getByText('Crédito de boas-vindas')).toBeInTheDocument()
    })
    expect(
      screen.getByRole('navigation', { name: 'Principal' }),
    ).toBeInTheDocument()
    expect(
      within(
        screen.getByRole('navigation', { name: 'Ações rápidas' }),
      ).getByRole('link', { name: 'Transferir' }),
    ).toHaveAttribute('href', '/transferir')
    expect(screen.queryByLabelText('E-mail')).not.toBeInTheDocument()
  })
})
