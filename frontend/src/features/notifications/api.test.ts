import { http, HttpResponse } from 'msw'
import { beforeEach, describe, expect, it } from 'vitest'
import { getApiBaseUrl } from '@/shared/api/http-client'
import { setToken } from '@/shared/api/token-storage'
import { mswServer } from '@/test/msw'
import { UNREAD_NOTIFICATION } from '@/test/notification-fixtures'
import {
  fetchNotifications,
  markAllNotificationsRead,
  markNotificationRead,
} from './api'

const API_URL = getApiBaseUrl()

describe('API de notificações', () => {
  beforeEach(() => setToken('mock-token-1'))

  it('lista notificações com Bearer e preserva os campos do contrato', async () => {
    mswServer.use(
      http.get(`${API_URL}/notifications`, ({ request }) => {
        expect(request.headers.get('authorization')).toBe('Bearer mock-token-1')
        return HttpResponse.json([UNREAD_NOTIFICATION])
      }),
    )
    expect(await fetchNotifications()).toEqual([UNREAD_NOTIFICATION])
  })

  it('marca uma notificação com PATCH e somente read true', async () => {
    mswServer.use(
      http.patch(`${API_URL}/notifications/1`, async ({ request }) => {
        expect(request.headers.get('authorization')).toBe('Bearer mock-token-1')
        expect(await request.json()).toEqual({ read: true })
        return HttpResponse.json({ ...UNREAD_NOTIFICATION, read: true })
      }),
    )
    expect(await markNotificationRead(1)).toEqual({
      ...UNREAD_NOTIFICATION,
      read: true,
    })
  })

  it('marca todas com POST sem corpo e aceita resposta 204', async () => {
    mswServer.use(
      http.post(`${API_URL}/notifications/read-all`, async ({ request }) => {
        expect(request.headers.get('authorization')).toBe('Bearer mock-token-1')
        expect(await request.text()).toBe('')
        return new HttpResponse(null, { status: 204 })
      }),
    )
    expect(await markAllNotificationsRead()).toBeUndefined()
  })

  it.each([0, -1, 1.5, Number.POSITIVE_INFINITY])(
    'rejeita identificador inválido antes de consultar: %s',
    async (id) => {
      await expect(markNotificationRead(id)).rejects.toThrow(RangeError)
    },
  )

  it('preserva o 404 em Problem Details quando a notificação não existe', async () => {
    mswServer.use(
      http.patch(`${API_URL}/notifications/1`, () =>
        HttpResponse.json(
          {
            status: 404,
            code: 'not_found',
            detail: 'Notificação não encontrada.',
          },
          { status: 404 },
        ),
      ),
    )
    await expect(markNotificationRead(1)).rejects.toMatchObject({
      status: 404,
      code: 'not_found',
    })
  })

  it('propaga cancelamento da consulta', async () => {
    mswServer.use(
      http.get(`${API_URL}/notifications`, () => HttpResponse.json([])),
    )
    const controller = new AbortController()
    controller.abort()
    await expect(fetchNotifications(controller.signal)).rejects.toMatchObject({
      name: 'AbortError',
    })
  })
})
