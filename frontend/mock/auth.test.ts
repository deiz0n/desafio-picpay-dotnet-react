import fs from 'node:fs'
import http from 'node:http'
import type { AddressInfo } from 'node:net'
import os from 'node:os'
import path from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { createMockServer } from './app.ts'
import { resetDatabase } from './seed.ts'

describe('auth e fundação do servidor mock', () => {
  let tempDir: string
  let dbPath: string
  let server: http.Server
  let baseUrl: string

  beforeEach(async () => {
    tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'dudupay-auth-'))
    dbPath = path.join(tempDir, 'db.json')
    resetDatabase(dbPath, new Date('2026-11-15T12:00:00.000Z'))

    const app = await createMockServer({ dbPath })
    server = http.createServer(app.listener)
    await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve))
    const { port } = server.address() as AddressInfo
    baseUrl = `http://127.0.0.1:${port}`
  })

  afterEach(async () => {
    await new Promise<void>((resolve) => server.close(() => resolve()))
    fs.rmSync(tempDir, { recursive: true, force: true })
  })

  it('POST /auth/login retorna 200 com token mock-token-<id> e usuário sem senha quando credenciais estão corretas (case-insensitive no e-mail)', async () => {
    const response = await fetch(`${baseUrl}/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        email: '  ANA@DUDUPAY.TEST  ',
        password: 'senha1234',
      }),
    })

    expect(response.status).toBe(200)
    expect(response.headers.get('access-control-allow-origin')).toBe('*')
    const body = (await response.json()) as {
      token: string
      user: Record<string, unknown>
    }
    expect(body).toEqual({
      token: 'mock-token-1',
      user: {
        id: 1,
        name: 'Ana Souza',
        email: 'ana@dudupay.test',
        document: '52998224725',
        type: 'common',
      },
    })
    expect(body.user.password).toBeUndefined()
  })

  it('POST /auth/login retorna 401 invalid_credentials em Problem Details para e-mail inexistente ou senha errada', async () => {
    const wrongPassword = await fetch(`${baseUrl}/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        email: 'ana@dudupay.test',
        password: 'errada',
      }),
    })

    expect(wrongPassword.status).toBe(401)
    expect(wrongPassword.headers.get('content-type')).toContain(
      'application/problem+json',
    )
    const body1 = (await wrongPassword.json()) as { code: string }
    expect(body1).toMatchObject({
      type: 'https://dudupay.local/errors/invalid_credentials',
      status: 401,
      code: 'invalid_credentials',
    })

    const unknownEmail = await fetch(`${baseUrl}/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        email: 'inexistente@dudupay.test',
        password: 'senha1234',
      }),
    })

    expect(unknownEmail.status).toBe(401)
    const body2 = (await unknownEmail.json()) as { code: string }
    expect(body2.code).toBe('invalid_credentials')
  })

  it('rotas protegidas retornam 401 unauthorized sem token, com token malformado ou de usuário inexistente', async () => {
    const noToken = await fetch(`${baseUrl}/users`)
    expect(noToken.status).toBe(401)
    expect(noToken.headers.get('content-type')).toContain(
      'application/problem+json',
    )
    expect(await noToken.json()).toMatchObject({
      type: 'https://dudupay.local/errors/unauthorized',
      status: 401,
      code: 'unauthorized',
    })

    const badFormat = await fetch(`${baseUrl}/users`, {
      headers: { Authorization: 'Bearer token-invalido' },
    })
    expect(badFormat.status).toBe(401)

    const unknownUser = await fetch(`${baseUrl}/users`, {
      headers: { Authorization: 'Bearer mock-token-999' },
    })
    expect(unknownUser.status).toBe(401)
  })

  it('retorna 422 validation_error em Problem Details quando o JSON do corpo é malformado', async () => {
    const response = await fetch(`${baseUrl}/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: '{ json quebrado',
    })

    expect(response.status).toBe(422)
    expect(response.headers.get('content-type')).toContain(
      'application/problem+json',
    )
    const body = await response.json()
    expect(body).toMatchObject({
      type: 'https://dudupay.local/errors/validation_error',
      status: 422,
      code: 'validation_error',
    })
  })

  it('responde a preflight CORS (OPTIONS) com 204 e headers permitidos', async () => {
    const response = await fetch(`${baseUrl}/auth/login`, {
      method: 'OPTIONS',
    })

    expect(response.status).toBe(204)
    expect(response.headers.get('access-control-allow-origin')).toBe('*')
    expect(response.headers.get('access-control-allow-headers')).toContain(
      'X-Mock-Authorizer',
    )
  })

  it('delega rotas não interceptadas ao createApp(db) do json-server', async () => {
    const response = await fetch(`${baseUrl}/wallets?userId=1`)
    expect(response.status).toBe(200)
    const wallets = (await response.json()) as Array<{
      userId: number
      balance: number
    }>
    expect(wallets).toEqual([{ id: 1, userId: 1, balance: 1500.0 }])
  })
})
