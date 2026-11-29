import { http, HttpResponse } from 'msw'
import { getApiBaseUrl } from '@/shared/api/http-client'

const API_URL = getApiBaseUrl()

export const dashboardHandlers = [
  http.get(`${API_URL}/wallets/me`, () =>
    HttpResponse.json({ userId: 6, balance: 1000 }),
  ),
  http.get(`${API_URL}/transactions/me/summary`, () =>
    HttpResponse.json({ month: '2026-11', sent: 0, received: 1000 }),
  ),
  http.get(`${API_URL}/transactions/me`, () =>
    HttpResponse.json([
      {
        id: 1,
        kind: 'welcome_credit',
        value: 1000,
        counterparty: null,
        createdAt: '2026-11-28T12:00:00.000Z',
      },
    ]),
  ),
  http.get(`${API_URL}/notifications`, () => HttpResponse.json([])),
]
