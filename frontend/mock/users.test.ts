import fs from 'node:fs'
import http from 'node:http'
import type { AddressInfo } from 'node:net'
import os from 'node:os'
import path from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { createMockServer, type ProblemDetails } from './app.ts'
import { resetDatabase, type MockDatabase } from './seed.ts'

describe('endpoints de usuários (/users, /users/me, /users?search=)', () => {
  let tempDir: string
  let dbPath: string
  let server: http.Server
  let baseUrl: string

  beforeEach(async () => {
    tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'dudupay-users-'))
    dbPath = path.join(tempDir, 'db.json')
    resetDatabase(dbPath, new Date('2026-11-15T12:00:00.000Z'))

    const app = await createMockServer({
      dbPath,
      now: () => new Date('2026-11-16T10:00:00.000Z'),
    })
    server = http.createServer(app.listener)
    await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve))
    const { port } = server.address() as AddressInfo
    baseUrl = `http://127.0.0.1:${port}`
  })

  afterEach(async () => {
    await new Promise<void>((resolve) => server.close(() => resolve()))
    fs.rmSync(tempDir, { recursive: true, force: true })
  })

  it('POST /users cria usuário comum ou lojista com e-mail normalizado, carteira com R$ 1.000,00 e movimentação welcome_credit', async () => {
    const response = await fetch(`${baseUrl}/users`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name: '  Diego Martins  ',
        document: '70505741040',
        email: '  Diego.Martins@DuduPay.Test  ',
        password: 'senha-segura',
        type: 'common',
      }),
    })

    expect(response.status).toBe(201)
    const created = (await response.json()) as Record<string, unknown>
    expect(created).toEqual({
      id: 6,
      name: 'Diego Martins',
      document: '70505741040',
      email: 'diego.martins@dudupay.test',
      type: 'common',
    })
    expect(created.password).toBeUndefined()

    const saved = JSON.parse(fs.readFileSync(dbPath, 'utf-8'))
    const wallet = saved.wallets.find((w: { userId: number }) => w.userId === 6)
    expect(wallet).toMatchObject({ userId: 6, balance: 1000.0 })

    const welcomeTx = saved.transactions.find(
      (t: { userId: number; kind: string }) =>
        t.userId === 6 && t.kind === 'welcome_credit',
    )
    expect(welcomeTx).toMatchObject({
      userId: 6,
      kind: 'welcome_credit',
      value: 1000.0,
      counterparty: null,
      createdAt: '2026-11-16T10:00:00.000Z',
    })
  })

  it('POST /users retorna 409 email_taken e 409 document_taken com errors no campo correspondente', async () => {
    const emailDup = await fetch(`${baseUrl}/users`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name: 'Outra Ana',
        document: '70505741040',
        email: 'ANA@DUDUPAY.TEST',
        password: 'senha-segura',
        type: 'common',
      }),
    })

    expect(emailDup.status).toBe(409)
    const bodyEmail = (await emailDup.json()) as ProblemDetails
    expect(bodyEmail).toMatchObject({
      status: 409,
      code: 'email_taken',
      errors: [{ field: 'email' }],
    })

    const docDup = await fetch(`${baseUrl}/users`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name: 'Outra Ana',
        document: '52998224725',
        email: 'nova@dudupay.test',
        password: 'senha-segura',
        type: 'common',
      }),
    })

    expect(docDup.status).toBe(409)
    const bodyDoc = (await docDup.json()) as ProblemDetails
    expect(bodyDoc).toMatchObject({
      status: 409,
      code: 'document_taken',
      errors: [{ field: 'document' }],
    })
  })

  it('POST /users retorna 422 validation_error acumulando todos os campos inválidos (nome, e-mail, senha, tipo, documento CPF/CNPJ)', async () => {
    const allInvalid = await fetch(`${baseUrl}/users`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name: '   ',
        document: '123',
        email: 'email-invalido',
        password: 'curta',
        type: 'admin',
      }),
    })

    expect(allInvalid.status).toBe(422)
    const body = (await allInvalid.json()) as ProblemDetails
    expect(body.code).toBe('validation_error')
    const fields = body.errors?.map((e) => e.field) ?? []
    expect(fields).toEqual(
      expect.arrayContaining(['name', 'email', 'password', 'type', 'document']),
    )

    const merchantWithCpf = await fetch(`${baseUrl}/users`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name: 'Loja com CPF',
        document: '52998224725',
        email: 'loja@dudupay.test',
        password: 'senha-segura',
        type: 'merchant',
      }),
    })

    expect(merchantWithCpf.status).toBe(422)
    const bodyMerchant = (await merchantWithCpf.json()) as ProblemDetails
    expect(bodyMerchant.errors?.map((e) => e.field)).toEqual(['document'])
  })

  it('GET /users/me retorna o usuário autenticado sem o campo password', async () => {
    const response = await fetch(`${baseUrl}/users/me`, {
      headers: { Authorization: 'Bearer mock-token-1' },
    })

    expect(response.status).toBe(200)
    const user = (await response.json()) as Record<string, unknown>
    expect(user).toEqual({
      id: 1,
      name: 'Ana Souza',
      email: 'ana@dudupay.test',
      document: '52998224725',
      type: 'common',
    })
    expect(user.password).toBeUndefined()
  })

  it('PATCH /users/me atualiza nome, e-mail e senha (exigindo currentPassword correta) e persiste no banco', async () => {
    const response = await fetch(`${baseUrl}/users/me`, {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        Authorization: 'Bearer mock-token-1',
      },
      body: JSON.stringify({
        name: '  Ana Paula Souza  ',
        email: '  ANA.PAULA@DUDUPAY.TEST ',
        currentPassword: 'senha1234',
        password: 'nova-senha-forte',
      }),
    })

    expect(response.status).toBe(200)
    const updated = (await response.json()) as Record<string, unknown>
    expect(updated).toEqual({
      id: 1,
      name: 'Ana Paula Souza',
      email: 'ana.paula@dudupay.test',
      document: '52998224725',
      type: 'common',
    })

    const persisted = JSON.parse(
      fs.readFileSync(dbPath, 'utf-8'),
    ) as MockDatabase
    expect(persisted.users.find((user) => user.id === 1)).toMatchObject({
      ...updated,
      password: 'nova-senha-forte',
    })

    const freshRead = await fetch(`${baseUrl}/users/me`, {
      headers: { Authorization: 'Bearer mock-token-1' },
    })
    expect(freshRead.status).toBe(200)
    expect(await freshRead.json()).toEqual(updated)

    const loginWithNewPassword = await fetch(`${baseUrl}/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        email: 'ana.paula@dudupay.test',
        password: 'nova-senha-forte',
      }),
    })
    expect(loginWithNewPassword.status).toBe(200)

    const loginWithOldPassword = await fetch(`${baseUrl}/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        email: 'ana.paula@dudupay.test',
        password: 'senha1234',
      }),
    })
    expect(loginWithOldPassword.status).toBe(401)
  })

  it('PATCH /users/me retorna 409 email_taken, 422 invalid_current_password e 422 validation_error', async () => {
    const emailTaken = await fetch(`${baseUrl}/users/me`, {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        Authorization: 'Bearer mock-token-1',
      },
      body: JSON.stringify({
        email: 'bruno@dudupay.test',
      }),
    })
    expect(emailTaken.status).toBe(409)
    expect(((await emailTaken.json()) as ProblemDetails).code).toBe(
      'email_taken',
    )

    const wrongCurrentPassword = await fetch(`${baseUrl}/users/me`, {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        Authorization: 'Bearer mock-token-1',
      },
      body: JSON.stringify({
        currentPassword: 'senha-errada',
        password: 'nova-senha-forte',
      }),
    })
    expect(wrongCurrentPassword.status).toBe(422)
    expect(((await wrongCurrentPassword.json()) as ProblemDetails).code).toBe(
      'invalid_current_password',
    )

    const invalidFields = await fetch(`${baseUrl}/users/me`, {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        Authorization: 'Bearer mock-token-1',
      },
      body: JSON.stringify({
        name: '',
        email: 'invalido',
        currentPassword: 'senha1234',
        password: '123',
      }),
    })
    expect(invalidFields.status).toBe(422)
    const bodyInvalid = (await invalidFields.json()) as ProblemDetails
    expect(bodyInvalid.code).toBe('validation_error')
    expect(bodyInvalid.errors?.map((e) => e.field)).toEqual(
      expect.arrayContaining(['name', 'email', 'password']),
    )
  })

  it('GET /users?search= encontra por e-mail ou documento exato, ignora o próprio usuário, retorna [] quando vazio e omite email/document/password', async () => {
    const byEmail = await fetch(
      `${baseUrl}/users?search=${encodeURIComponent('BRUNO@DUDUPAY.TEST')}`,
      {
        headers: { Authorization: 'Bearer mock-token-1' },
      },
    )
    expect(byEmail.status).toBe(200)
    expect(await byEmail.json()).toEqual([
      { id: 2, name: 'Bruno Lima', type: 'common' },
    ])

    const byDoc = await fetch(`${baseUrl}/users?search=11222333000181`, {
      headers: { Authorization: 'Bearer mock-token-1' },
    })
    expect(byDoc.status).toBe(200)
    expect(await byDoc.json()).toEqual([
      { id: 4, name: 'Padaria do Zé', type: 'merchant' },
    ])

    const selfByEmail = await fetch(
      `${baseUrl}/users?search=ana@dudupay.test`,
      {
        headers: { Authorization: 'Bearer mock-token-1' },
      },
    )
    expect(selfByEmail.status).toBe(200)
    expect(await selfByEmail.json()).toEqual([])

    const emptySearch = await fetch(`${baseUrl}/users?search=`, {
      headers: { Authorization: 'Bearer mock-token-1' },
    })
    expect(emptySearch.status).toBe(200)
    expect(await emptySearch.json()).toEqual([])
  })
})
