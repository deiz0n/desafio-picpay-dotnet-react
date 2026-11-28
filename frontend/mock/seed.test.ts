import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { describe, expect, it } from 'vitest'
import { isValidCnpj, isValidCpf } from '../src/lib/document.ts'
import { createSeedData, ensureDatabase, resetDatabase } from './seed.ts'

describe('seed', () => {
  it('gera os 5 usuários do contrato com documentos válidos, carteiras, movimentações no mês corrente e notificações', () => {
    const referenceDate = new Date('2026-11-15T12:00:00.000Z')
    const data = createSeedData(referenceDate)

    expect(data.users).toHaveLength(5)
    expect(
      data.users.map((u) => ({
        id: u.id,
        name: u.name,
        type: u.type,
        email: u.email,
      })),
    ).toEqual([
      { id: 1, name: 'Ana Souza', type: 'common', email: 'ana@dudupay.test' },
      {
        id: 2,
        name: 'Bruno Lima',
        type: 'common',
        email: 'bruno@dudupay.test',
      },
      {
        id: 3,
        name: 'Carla Dias',
        type: 'common',
        email: 'carla@dudupay.test',
      },
      {
        id: 4,
        name: 'Padaria do Zé',
        type: 'merchant',
        email: 'padaria@dudupay.test',
      },
      {
        id: 5,
        name: 'Livraria Central',
        type: 'merchant',
        email: 'livraria@dudupay.test',
      },
    ])

    for (const user of data.users) {
      expect(user.password).toBe('senha1234')
      if (user.type === 'common') {
        expect(isValidCpf(user.document)).toBe(true)
      } else {
        expect(isValidCnpj(user.document)).toBe(true)
      }
    }

    expect(data.wallets).toEqual([
      { id: 1, userId: 1, balance: 1500.0 },
      { id: 2, userId: 2, balance: 800.0 },
      { id: 3, userId: 3, balance: 200.0 },
      { id: 4, userId: 4, balance: 3500.0 },
      { id: 5, userId: 5, balance: 0.0 },
    ])

    expect(data.transactions.length).toBeGreaterThanOrEqual(4)
    for (const tx of data.transactions) {
      expect(tx.createdAt.startsWith('2026-11-')).toBe(true)
    }

    expect(data.notifications.length).toBeGreaterThanOrEqual(2)
    for (const notification of data.notifications) {
      expect(notification.type).toBe('transfer_received')
      expect(notification.createdAt.startsWith('2026-11-')).toBe(true)
    }
  })

  it('ensureDatabase cria o db.json se não existir e resetDatabase restaura o seed inicial', () => {
    const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'dudupay-seed-'))
    const dbPath = path.join(tempDir, 'db.json')
    const referenceDate = new Date('2026-11-20T10:00:00.000Z')

    try {
      ensureDatabase(dbPath, referenceDate)
      expect(fs.existsSync(dbPath)).toBe(true)

      const initial = JSON.parse(fs.readFileSync(dbPath, 'utf-8'))
      expect(initial.users).toHaveLength(5)

      fs.writeFileSync(
        dbPath,
        JSON.stringify({
          users: [],
          wallets: [],
          transactions: [],
          notifications: [],
        }),
      )
      ensureDatabase(dbPath, referenceDate)
      const untouched = JSON.parse(fs.readFileSync(dbPath, 'utf-8'))
      expect(untouched.users).toHaveLength(0)

      resetDatabase(dbPath, referenceDate)
      const restored = JSON.parse(fs.readFileSync(dbPath, 'utf-8'))
      expect(restored.users).toHaveLength(5)
    } finally {
      fs.rmSync(tempDir, { recursive: true, force: true })
    }
  })
})
