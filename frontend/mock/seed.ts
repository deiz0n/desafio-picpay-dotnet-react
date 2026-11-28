import fs from 'node:fs'
import path from 'node:path'

export type MockUserType = 'common' | 'merchant'

export interface MockUser {
  id: number
  name: string
  document: string
  email: string
  password: string
  type: MockUserType
}

export interface MockWallet {
  id: number
  userId: number
  balance: number
}

export type MockTransactionKind = 'sent' | 'received' | 'welcome_credit'

export interface MockTransactionCounterparty {
  id: number
  name: string
}

export interface MockTransaction {
  id: number
  userId: number
  kind: MockTransactionKind
  value: number
  counterparty: MockTransactionCounterparty | null
  createdAt: string
}

export interface MockNotificationFrom {
  id: number
  name: string
}

export interface MockNotification {
  id: number
  userId: number
  type: 'transfer_received'
  transferId: number
  from: MockNotificationFrom
  value: number
  read: boolean
  createdAt: string
}

export interface MockTransfer {
  id: number
  value: number
  payer: number
  payee: number
  createdAt: string
}

export interface MockDatabase {
  users: MockUser[]
  wallets: MockWallet[]
  transactions: MockTransaction[]
  transfers: MockTransfer[]
  notifications: MockNotification[]
}

export const DEFAULT_DB_PATH = path.resolve(import.meta.dirname, 'db.json')

function currentYearMonth(referenceDate: Date): string {
  const year = referenceDate.getUTCFullYear()
  const month = String(referenceDate.getUTCMonth() + 1).padStart(2, '0')
  return `${year}-${month}`
}

export function createSeedData(referenceDate: Date = new Date()): MockDatabase {
  const ym = currentYearMonth(referenceDate)

  const users: MockUser[] = [
    {
      id: 1,
      name: 'Ana Souza',
      type: 'common',
      document: '52998224725',
      email: 'ana@dudupay.test',
      password: 'senha1234',
    },
    {
      id: 2,
      name: 'Bruno Lima',
      type: 'common',
      document: '11144477735',
      email: 'bruno@dudupay.test',
      password: 'senha1234',
    },
    {
      id: 3,
      name: 'Carla Dias',
      type: 'common',
      document: '12345678909',
      email: 'carla@dudupay.test',
      password: 'senha1234',
    },
    {
      id: 4,
      name: 'Padaria do Zé',
      type: 'merchant',
      document: '11222333000181',
      email: 'padaria@dudupay.test',
      password: 'senha1234',
    },
    {
      id: 5,
      name: 'Livraria Central',
      type: 'merchant',
      document: '11444777000161',
      email: 'livraria@dudupay.test',
      password: 'senha1234',
    },
  ]

  const wallets: MockWallet[] = [
    { id: 1, userId: 1, balance: 1500.0 },
    { id: 2, userId: 2, balance: 800.0 },
    { id: 3, userId: 3, balance: 200.0 },
    { id: 4, userId: 4, balance: 3500.0 },
    { id: 5, userId: 5, balance: 0.0 },
  ]

  const transfers: MockTransfer[] = [
    {
      id: 1,
      value: 200.0,
      payer: 2,
      payee: 1,
      createdAt: `${ym}-02T14:30:00.000Z`,
    },
    {
      id: 2,
      value: 35.9,
      payer: 1,
      payee: 4,
      createdAt: `${ym}-03T09:15:00.000Z`,
    },
    {
      id: 3,
      value: 120.0,
      payer: 3,
      payee: 1,
      createdAt: `${ym}-04T18:45:00.000Z`,
    },
  ]

  const transactions: MockTransaction[] = [
    {
      id: 1,
      userId: 1,
      kind: 'welcome_credit',
      value: 1000.0,
      counterparty: null,
      createdAt: `${ym}-01T10:00:00.000Z`,
    },
    {
      id: 2,
      userId: 2,
      kind: 'welcome_credit',
      value: 1000.0,
      counterparty: null,
      createdAt: `${ym}-01T10:05:00.000Z`,
    },
    {
      id: 3,
      userId: 2,
      kind: 'sent',
      value: 200.0,
      counterparty: { id: 1, name: 'Ana Souza' },
      createdAt: `${ym}-02T14:30:00.000Z`,
    },
    {
      id: 4,
      userId: 1,
      kind: 'received',
      value: 200.0,
      counterparty: { id: 2, name: 'Bruno Lima' },
      createdAt: `${ym}-02T14:30:00.000Z`,
    },
    {
      id: 5,
      userId: 1,
      kind: 'sent',
      value: 35.9,
      counterparty: { id: 4, name: 'Padaria do Zé' },
      createdAt: `${ym}-03T09:15:00.000Z`,
    },
    {
      id: 6,
      userId: 4,
      kind: 'received',
      value: 35.9,
      counterparty: { id: 1, name: 'Ana Souza' },
      createdAt: `${ym}-03T09:15:00.000Z`,
    },
    {
      id: 7,
      userId: 3,
      kind: 'sent',
      value: 120.0,
      counterparty: { id: 1, name: 'Ana Souza' },
      createdAt: `${ym}-04T18:45:00.000Z`,
    },
    {
      id: 8,
      userId: 1,
      kind: 'received',
      value: 120.0,
      counterparty: { id: 3, name: 'Carla Dias' },
      createdAt: `${ym}-04T18:45:00.000Z`,
    },
  ]

  const notifications: MockNotification[] = [
    {
      id: 1,
      userId: 1,
      type: 'transfer_received',
      transferId: 1,
      from: { id: 2, name: 'Bruno Lima' },
      value: 200.0,
      read: true,
      createdAt: `${ym}-02T14:30:00.000Z`,
    },
    {
      id: 2,
      userId: 4,
      type: 'transfer_received',
      transferId: 2,
      from: { id: 1, name: 'Ana Souza' },
      value: 35.9,
      read: false,
      createdAt: `${ym}-03T09:15:00.000Z`,
    },
    {
      id: 3,
      userId: 1,
      type: 'transfer_received',
      transferId: 3,
      from: { id: 3, name: 'Carla Dias' },
      value: 120.0,
      read: false,
      createdAt: `${ym}-04T18:45:00.000Z`,
    },
  ]

  return {
    users,
    wallets,
    transactions,
    transfers,
    notifications,
  }
}

export function writeDatabase(dbPath: string, data: MockDatabase): void {
  fs.mkdirSync(path.dirname(dbPath), { recursive: true })
  fs.writeFileSync(dbPath, `${JSON.stringify(data, null, 2)}\n`, 'utf-8')
}

export function ensureDatabase(
  dbPath: string = DEFAULT_DB_PATH,
  referenceDate: Date = new Date(),
): string {
  if (!fs.existsSync(dbPath)) {
    writeDatabase(dbPath, createSeedData(referenceDate))
  }
  return dbPath
}

export function resetDatabase(
  dbPath: string = DEFAULT_DB_PATH,
  referenceDate: Date = new Date(),
): string {
  writeDatabase(dbPath, createSeedData(referenceDate))
  return dbPath
}
