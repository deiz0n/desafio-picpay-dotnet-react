import fs from 'node:fs'
import http from 'node:http'
import type { AddressInfo } from 'node:net'
import os from 'node:os'
import path from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { createMockServer, type ProblemDetails } from './app.ts'
import { resetDatabase } from './seed.ts'

describe('endpoints de transferência e notificações (/transfer, /notifications)', () => {
  let tempDir: string
  let dbPath: string
  let server: http.Server
  let baseUrl: string

  beforeEach(async () => {
    tempDir = fs.mkdtempSync(
      path.join(os.tmpdir(), 'dudupay-transfer-notifications-'),
    )
    dbPath = path.join(tempDir, 'db.json')
    resetDatabase(dbPath, new Date('2026-11-15T12:00:00.000Z'))

    const app = await createMockServer({
      dbPath,
      now: () => new Date('2026-11-18T15:00:00.000Z'),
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

  it('POST /transfer debita pagador, credita recebedor, registra movimentações sent/received e cria notificação transfer_received para o recebedor', async () => {
    const response = await fetch(`${baseUrl}/transfer`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: 'Bearer mock-token-1',
      },
      body: JSON.stringify({
        value: 150.25,
        payer: 1,
        payee: 4,
      }),
    })

    expect(response.status).toBe(201)
    const transfer = (await response.json()) as Record<string, unknown>
    expect(transfer).toEqual({
      id: 4,
      value: 150.25,
      payer: 1,
      payee: 4,
      createdAt: '2026-11-18T15:00:00.000Z',
    })

    const saved = JSON.parse(fs.readFileSync(dbPath, 'utf-8'))
    const payerWallet = saved.wallets.find(
      (w: { userId: number }) => w.userId === 1,
    )
    const payeeWallet = saved.wallets.find(
      (w: { userId: number }) => w.userId === 4,
    )
    expect(payerWallet.balance).toBe(1349.75)
    expect(payeeWallet.balance).toBe(3650.25)

    const payerTxsResponse = await fetch(`${baseUrl}/transactions/me?limit=1`, {
      headers: { Authorization: 'Bearer mock-token-1' },
    })
    expect(await payerTxsResponse.json()).toEqual([
      {
        id: 9,
        kind: 'sent',
        value: 150.25,
        counterparty: { id: 4, name: 'Padaria do Zé' },
        createdAt: '2026-11-18T15:00:00.000Z',
      },
    ])

    const payeeTxsResponse = await fetch(`${baseUrl}/transactions/me?limit=1`, {
      headers: { Authorization: 'Bearer mock-token-4' },
    })
    expect(await payeeTxsResponse.json()).toEqual([
      {
        id: 10,
        kind: 'received',
        value: 150.25,
        counterparty: { id: 1, name: 'Ana Souza' },
        createdAt: '2026-11-18T15:00:00.000Z',
      },
    ])

    const notificationsResponse = await fetch(`${baseUrl}/notifications`, {
      headers: { Authorization: 'Bearer mock-token-4' },
    })
    const notifications = (await notificationsResponse.json()) as Array<
      Record<string, unknown>
    >
    expect(notifications[0]).toEqual({
      id: 4,
      type: 'transfer_received',
      transferId: 4,
      from: { id: 1, name: 'Ana Souza' },
      value: 150.25,
      read: false,
      createdAt: '2026-11-18T15:00:00.000Z',
    })
  })

  it('POST /transfer retorna 422 para invalid_value (value <= 0), same_user (payer == payee), merchant_cannot_send e insufficient_balance sem alterar saldos', async () => {
    const before = JSON.parse(fs.readFileSync(dbPath, 'utf-8'))

    const zeroValue = await fetch(`${baseUrl}/transfer`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: 'Bearer mock-token-1',
      },
      body: JSON.stringify({ value: 0, payer: 1, payee: 2 }),
    })
    expect(zeroValue.status).toBe(422)
    expect(((await zeroValue.json()) as ProblemDetails).code).toBe(
      'invalid_value',
    )

    const negativeValue = await fetch(`${baseUrl}/transfer`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: 'Bearer mock-token-1',
      },
      body: JSON.stringify({ value: -10, payer: 1, payee: 2 }),
    })
    expect(negativeValue.status).toBe(422)
    expect(((await negativeValue.json()) as ProblemDetails).code).toBe(
      'invalid_value',
    )

    const sameUser = await fetch(`${baseUrl}/transfer`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: 'Bearer mock-token-1',
      },
      body: JSON.stringify({ value: 50, payer: 1, payee: 1 }),
    })
    expect(sameUser.status).toBe(422)
    expect(((await sameUser.json()) as ProblemDetails).code).toBe('same_user')

    const merchantSender = await fetch(`${baseUrl}/transfer`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: 'Bearer mock-token-4',
      },
      body: JSON.stringify({ value: 50, payer: 4, payee: 1 }),
    })
    expect(merchantSender.status).toBe(422)
    expect(((await merchantSender.json()) as ProblemDetails).code).toBe(
      'merchant_cannot_send',
    )

    const insufficientBalance = await fetch(`${baseUrl}/transfer`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: 'Bearer mock-token-3',
      },
      body: JSON.stringify({ value: 200.01, payer: 3, payee: 1 }),
    })
    expect(insufficientBalance.status).toBe(422)
    expect(((await insufficientBalance.json()) as ProblemDetails).code).toBe(
      'insufficient_balance',
    )

    const after = JSON.parse(fs.readFileSync(dbPath, 'utf-8'))
    expect(after.wallets).toEqual(before.wallets)
    expect(after.transactions).toEqual(before.transactions)
    expect(after.notifications).toEqual(before.notifications)
  })

  it('POST /transfer retorna 403 payer_mismatch quando payer != usuário autenticado e 404 user_not_found para recebedor inexistente sem alterar saldos', async () => {
    const before = JSON.parse(fs.readFileSync(dbPath, 'utf-8'))

    const mismatch = await fetch(`${baseUrl}/transfer`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: 'Bearer mock-token-1',
      },
      body: JSON.stringify({ value: 50, payer: 2, payee: 3 }),
    })
    expect(mismatch.status).toBe(403)
    expect(((await mismatch.json()) as ProblemDetails).code).toBe(
      'payer_mismatch',
    )

    const unknownPayee = await fetch(`${baseUrl}/transfer`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: 'Bearer mock-token-1',
      },
      body: JSON.stringify({ value: 50, payer: 1, payee: 999 }),
    })
    expect(unknownPayee.status).toBe(404)
    expect(((await unknownPayee.json()) as ProblemDetails).code).toBe(
      'user_not_found',
    )

    const after = JSON.parse(fs.readFileSync(dbPath, 'utf-8'))
    expect(after.wallets).toEqual(before.wallets)
  })

  it('POST /transfer respeita X-Mock-Authorizer: deny (403 transfer_denied) e down (503 authorizer_unavailable) sem alterar saldos', async () => {
    const before = JSON.parse(fs.readFileSync(dbPath, 'utf-8'))

    const denied = await fetch(`${baseUrl}/transfer`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: 'Bearer mock-token-1',
        'X-Mock-Authorizer': 'deny',
      },
      body: JSON.stringify({ value: 50, payer: 1, payee: 2 }),
    })
    expect(denied.status).toBe(403)
    expect(((await denied.json()) as ProblemDetails).code).toBe(
      'transfer_denied',
    )

    const down = await fetch(`${baseUrl}/transfer`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: 'Bearer mock-token-1',
        'X-Mock-Authorizer': 'down',
      },
      body: JSON.stringify({ value: 50, payer: 1, payee: 2 }),
    })
    expect(down.status).toBe(503)
    expect(((await down.json()) as ProblemDetails).code).toBe(
      'authorizer_unavailable',
    )

    const after = JSON.parse(fs.readFileSync(dbPath, 'utf-8'))
    expect(after.wallets).toEqual(before.wallets)
    expect(after.transactions).toEqual(before.transactions)
    expect(after.notifications).toEqual(before.notifications)
  })

  it('GET /notifications lista notificações do usuário autenticado mais recentes primeiro com from { id, name }', async () => {
    const response = await fetch(`${baseUrl}/notifications`, {
      headers: { Authorization: 'Bearer mock-token-1' },
    })

    expect(response.status).toBe(200)
    const items = (await response.json()) as Array<Record<string, unknown>>
    expect(items).toEqual([
      {
        id: 3,
        type: 'transfer_received',
        transferId: 3,
        from: { id: 3, name: 'Carla Dias' },
        value: 120.0,
        read: false,
        createdAt: '2026-11-04T18:45:00.000Z',
      },
      {
        id: 1,
        type: 'transfer_received',
        transferId: 1,
        from: { id: 2, name: 'Bruno Lima' },
        value: 200.0,
        read: true,
        createdAt: '2026-11-02T14:30:00.000Z',
      },
    ])
  })

  it('PATCH /notifications/:id marca notificação como lida e retorna 404 para id inexistente ou de outro usuário', async () => {
    const patchOk = await fetch(`${baseUrl}/notifications/3`, {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        Authorization: 'Bearer mock-token-1',
      },
      body: JSON.stringify({ read: true }),
    })
    expect(patchOk.status).toBe(200)
    expect(await patchOk.json()).toMatchObject({
      id: 3,
      read: true,
    })

    const persistedAfterPatch = JSON.parse(fs.readFileSync(dbPath, 'utf-8'))
    const savedNotif3 = persistedAfterPatch.notifications.find(
      (n: { id: number }) => n.id === 3,
    )
    expect(savedNotif3.read).toBe(true)

    const reloadList = await fetch(`${baseUrl}/notifications`, {
      headers: { Authorization: 'Bearer mock-token-1' },
    })
    const reloadedItems = (await reloadList.json()) as Array<{
      id: number
      read: boolean
    }>
    expect(reloadedItems.find((n) => n.id === 3)?.read).toBe(true)

    const otherUserNotif = await fetch(`${baseUrl}/notifications/2`, {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        Authorization: 'Bearer mock-token-1',
      },
      body: JSON.stringify({ read: true }),
    })
    expect(otherUserNotif.status).toBe(404)
    expect(((await otherUserNotif.json()) as ProblemDetails).code).toBe(
      'not_found',
    )

    const notFound = await fetch(`${baseUrl}/notifications/999`, {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        Authorization: 'Bearer mock-token-1',
      },
      body: JSON.stringify({ read: true }),
    })
    expect(notFound.status).toBe(404)
  })

  it('POST /notifications/read-all marca todas as notificações do usuário como lidas e retorna 204', async () => {
    const readAll = await fetch(`${baseUrl}/notifications/read-all`, {
      method: 'POST',
      headers: { Authorization: 'Bearer mock-token-1' },
    })
    expect(readAll.status).toBe(204)

    const listAfter = await fetch(`${baseUrl}/notifications`, {
      headers: { Authorization: 'Bearer mock-token-1' },
    })
    const items = (await listAfter.json()) as Array<{ read: boolean }>
    expect(items.every((n) => n.read)).toBe(true)

    const otherUserNotifs = await fetch(`${baseUrl}/notifications`, {
      headers: { Authorization: 'Bearer mock-token-4' },
    })
    const otherItems = (await otherUserNotifs.json()) as Array<{
      id: number
      read: boolean
    }>
    expect(otherItems[0]).toMatchObject({ id: 2, read: false })
  })
})
