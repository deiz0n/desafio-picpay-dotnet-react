import { act, renderHook, waitFor } from '@testing-library/react'
import { http, HttpResponse } from 'msw'
import type { ReactNode } from 'react'
import { beforeEach, describe, expect, it } from 'vitest'
import { AppProviders } from '@/app/providers'
import { useAuth } from '@/features/auth/auth-context'
import { AUTH_ME_QUERY_KEY } from '@/features/auth/auth-provider'
import { getApiBaseUrl } from '@/shared/api/http-client'
import { createAppQueryClient } from '@/shared/api/query-client'
import { getToken, setToken } from '@/shared/api/token-storage'
import { mswServer } from '@/test/msw'
import { updateProfile, useUpdateProfileMutation } from './api'

const API_URL = getApiBaseUrl()
const ANA = {
  id: 1,
  name: 'Ana Souza',
  email: 'ana@dudupay.test',
  document: '52998224725',
  type: 'common' as const,
}
const UPDATED = { ...ANA, name: 'Ana Paula', email: 'nova@dudupay.test' }
const NEW_PASSWORD = 'nova-chave-2026'

function renderProfileHook() {
  const queryClient = createAppQueryClient({ retry: false })
  queryClient.setDefaultOptions({ mutations: { retry: 2, retryDelay: 0 } })
  return {
    queryClient,
    ...renderHook(
      () => ({ mutation: useUpdateProfileMutation(), auth: useAuth() }),
      {
        wrapper: ({ children }: { children: ReactNode }) => (
          <AppProviders queryClient={queryClient}>{children}</AppProviders>
        ),
      },
    ),
  }
}

describe('API do perfil', () => {
  beforeEach(() => {
    setToken('mock-token-1')
    mswServer.use(http.get(`${API_URL}/users/me`, () => HttpResponse.json(ANA)))
  })

  it('envia PATCH parcial com Bearer e remove propriedades que não pertencem à operação', async () => {
    mswServer.use(
      http.patch(`${API_URL}/users/me`, async ({ request }) => {
        expect(request.headers.get('authorization')).toBe('Bearer mock-token-1')
        expect(await request.json()).toEqual({ name: 'Ana Paula' })
        return HttpResponse.json(UPDATED)
      }),
    )
    const patch = {
      name: ' Ana Paula ',
      document: '11144477735',
      type: 'merchant',
      confirmPassword: 'Não enviar',
    }
    expect(await updateProfile(patch)).toEqual(UPDATED)
  })

  it('envia senha atual e nova sem confirmação, nome ou e-mail', async () => {
    mswServer.use(
      http.patch(`${API_URL}/users/me`, async ({ request }) => {
        expect(await request.json()).toEqual({
          currentPassword: ' senha atual ',
          password: NEW_PASSWORD,
        })
        return HttpResponse.json(ANA)
      }),
    )
    const patch = {
      currentPassword: ' senha atual ',
      password: NEW_PASSWORD,
      confirmPassword: NEW_PASSWORD,
      document: '11144477735',
    }
    await updateProfile(patch)
  })

  it('não envia PATCH vazio ou inválido', async () => {
    await expect(updateProfile({})).rejects.toThrow()
    await expect(updateProfile({ email: 'invalido' })).rejects.toThrow()
  })

  it('atualiza sessão e cache somente após sucesso e guarda apenas usuário público', async () => {
    let complete = () => {}
    const pending = new Promise<void>((resolve) => {
      complete = resolve
    })
    mswServer.use(
      http.patch(`${API_URL}/users/me`, async () => {
        await pending
        return HttpResponse.json({
          ...UPDATED,
          password: NEW_PASSWORD,
          currentPassword: 'não guardar',
        })
      }),
    )
    const { result, queryClient, unmount } = renderProfileHook()
    await waitFor(() =>
      expect(result.current.auth.status).toBe('authenticated'),
    )
    let operation: Promise<unknown> = Promise.resolve()
    act(() => {
      operation = result.current.mutation.mutateAsync({
        name: UPDATED.name,
        email: UPDATED.email,
      })
    })
    try {
      await waitFor(() => expect(result.current.mutation.isPending).toBe(true))
      expect(result.current.auth.user).toEqual(ANA)
      expect(
        queryClient.getQueryData([...AUTH_ME_QUERY_KEY, 'mock-token-1']),
      ).toEqual(ANA)
    } finally {
      complete()
    }
    await act(async () => {
      await operation
    })
    await waitFor(() => expect(result.current.auth.user).toEqual(UPDATED))
    expect(
      queryClient.getQueryData([...AUTH_ME_QUERY_KEY, 'mock-token-1']),
    ).toEqual(UPDATED)
    expect(result.current.mutation.data).toEqual(UPDATED)
    expect(getToken()).toBe('mock-token-1')
    expect(JSON.stringify(localStorage)).not.toContain(NEW_PASSWORD)
    unmount()
    queryClient.clear()
  })

  it.each([
    [409, 'email_taken'],
    [422, 'invalid_current_password'],
    [422, 'validation_error'],
    [500, 'internal_error'],
    [0, 'network_error'],
  ])(
    'preserva sessão/cache e não repete PATCH em erro %i %s',
    async (status, code) => {
      let requests = 0
      mswServer.use(
        http.patch(`${API_URL}/users/me`, () => {
          requests++
          return status === 0
            ? HttpResponse.error()
            : HttpResponse.json(
                { status, code, detail: 'Não foi possível salvar.' },
                { status },
              )
        }),
      )
      const { result, queryClient, unmount } = renderProfileHook()
      await waitFor(() =>
        expect(result.current.auth.status).toBe('authenticated'),
      )
      await act(async () => {
        await expect(
          result.current.mutation.mutateAsync({ name: UPDATED.name }),
        ).rejects.toMatchObject({ status, code })
      })
      expect(requests).toBe(1)
      expect(result.current.auth.user).toEqual(ANA)
      expect(
        queryClient.getQueryData([...AUTH_ME_QUERY_KEY, 'mock-token-1']),
      ).toEqual(ANA)
      expect(result.current.mutation.data).toBeUndefined()
      unmount()
      queryClient.clear()
    },
  )

  it('serializa alterações do perfil para não receber respostas concorrentes fora de ordem', async () => {
    let finishFirst = () => {}
    const pending = new Promise<void>((resolve) => {
      finishFirst = resolve
    })
    let requests = 0
    let inFlight = 0
    let peak = 0
    mswServer.use(
      http.patch(`${API_URL}/users/me`, async () => {
        requests++
        inFlight++
        peak = Math.max(peak, inFlight)
        const index = requests
        if (index === 1) await pending
        inFlight--
        return HttpResponse.json(
          index === 1 ? { ...ANA, name: UPDATED.name } : UPDATED,
        )
      }),
    )
    const { result, queryClient, unmount } = renderProfileHook()
    await waitFor(() =>
      expect(result.current.auth.status).toBe('authenticated'),
    )
    let operations: Promise<unknown> = Promise.resolve()
    act(() => {
      operations = Promise.all([
        result.current.mutation.mutateAsync({ name: UPDATED.name }),
        result.current.mutation.mutateAsync({ email: UPDATED.email }),
      ])
    })
    try {
      await waitFor(() => expect(requests).toBeGreaterThanOrEqual(1))
    } finally {
      finishFirst()
    }
    await act(async () => {
      await operations
    })
    expect(requests).toBe(2)
    expect(peak).toBe(1)
    await waitFor(() => expect(result.current.auth.user).toEqual(UPDATED))
    unmount()
    queryClient.clear()
  })

  it.each(['logout', 'another-user'])(
    'não restaura dados da sessão antiga após %s durante o PATCH',
    async (mode) => {
      let complete = () => {}
      const pending = new Promise<void>((resolve) => {
        complete = resolve
      })
      mswServer.use(
        http.patch(`${API_URL}/users/me`, async () => {
          await pending
          return HttpResponse.json(UPDATED)
        }),
      )
      const { result, queryClient, unmount } = renderProfileHook()
      await waitFor(() =>
        expect(result.current.auth.status).toBe('authenticated'),
      )
      let operation: Promise<unknown> = Promise.resolve()
      act(() => {
        operation = result.current.mutation.mutateAsync({ name: UPDATED.name })
      })
      const other = {
        ...ANA,
        id: 2,
        name: 'Bruno Lima',
        email: 'bruno@dudupay.test',
      }
      try {
        await waitFor(() =>
          expect(result.current.mutation.isPending).toBe(true),
        )
        act(() => {
          if (mode === 'logout') result.current.auth.logout()
          else result.current.auth.setSession('mock-token-2', other)
        })
      } finally {
        complete()
      }
      await act(async () => {
        await operation
      })
      expect(result.current.auth.user).toEqual(mode === 'logout' ? null : other)
      expect(getToken()).toBe(mode === 'logout' ? null : 'mock-token-2')
      expect(
        queryClient.getQueryData([...AUTH_ME_QUERY_KEY, 'mock-token-1']),
      ).toEqual(mode === 'logout' ? undefined : ANA)
      unmount()
      queryClient.clear()
    },
  )
})
