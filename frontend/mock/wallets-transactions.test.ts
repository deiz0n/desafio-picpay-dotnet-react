import fs from 'node:fs'
import http from 'node:http'
import type { AddressInfo } from 'node:net'
import os from 'node:os'
import path from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { createMockServer } from './app.ts'
import { resetDatabase } from './seed.ts'

describe('endpoints de carteira e movimentações (/wallets/me, /transactions/me, /transactions/me/summary)', () => {
  let tempDir: string
  let dbPath: string
  let server: http.Server
  let baseUrl: string

  beforeEach(async () => {
    tempDir = fs.mkdtempSync(
      path.join(os.tmpdir(), 'dudupay-wallets-transactions-'),
    )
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

  it('GET /wallets/me retorna userId e balance da carteira do usuário autenticado', async () => {
    const response = await fetch(`${baseUrl}/wallets/me`, {
      headers: { Authorization: 'Bearer mock-token-1' },
    })

    expect(response.status).toBe(200)
    expect(await response.json()).toEqual({
      userId: 1,
      balance: 1500.0,
    })

    const merchantWallet = await fetch(`${baseUrl}/wallets/me`, {
      headers: { Authorization: 'Bearer mock-token-5' },
    })
    expect(merchantWallet.status).toBe(200)
    expect(await merchantWallet.json()).toEqual({
      userId: 5,
      balance: 0.0,
    })
  })

  it('GET /transactions/me retorna movimentações do usuário mais recentes primeiro com counterparty e respeita limit', async () => {
    const response = await fetch(`${baseUrl}/transactions/me`, {
      headers: { Authorization: 'Bearer mock-token-1' },
    })

    expect(response.status).toBe(200)
    const items = (await response.json()) as Array<Record<string, unknown>>
    expect(items).toEqual([
      {
        id: 8,
        kind: 'received',
        value: 120.0,
        counterparty: { id: 3, name: 'Carla Dias' },
        createdAt: '2026-11-04T18:45:00.000Z',
      },
      {
        id: 5,
        kind: 'sent',
        value: 35.9,
        counterparty: { id: 4, name: 'Padaria do Zé' },
        createdAt: '2026-11-03T09:15:00.000Z',
      },
      {
        id: 4,
        kind: 'received',
        value: 200.0,
        counterparty: { id: 2, name: 'Bruno Lima' },
        createdAt: '2026-11-02T14:30:00.000Z',
      },
      {
        id: 1,
        kind: 'welcome_credit',
        value: 1000.0,
        counterparty: null,
        createdAt: '2026-11-01T10:00:00.000Z',
      },
    ])

    const limited = await fetch(`${baseUrl}/transactions/me?limit=2`, {
      headers: { Authorization: 'Bearer mock-token-1' },
    })
    expect(limited.status).toBe(200)
    const limitedItems = (await limited.json()) as Array<{ id: number }>
    expect(limitedItems.map((i) => i.id)).toEqual([8, 5])
  })

  it('GET /transactions/me/summary retorna month, sent e received do mês corrente sem somar welcome_credit em received', async () => {
    const response = await fetch(`${baseUrl}/transactions/me/summary`, {
      headers: { Authorization: 'Bearer mock-token-1' },
    })

    expect(response.status).toBe(200)
    expect(await response.json()).toEqual({
      month: '2026-11',
      sent: 35.9,
      received: 320.0,
    })

    const emptySummary = await fetch(`${baseUrl}/transactions/me/summary`, {
      headers: { Authorization: 'Bearer mock-token-5' },
    })
    expect(emptySummary.status).toBe(200)
    expect(await emptySummary.json()).toEqual({
      month: '2026-11',
      sent: 0.0,
      received: 0.0,
    })
  })
})
