import type { IncomingMessage, ServerResponse } from 'node:http'
import { createApp } from 'json-server/lib/app.js'
import { Low } from 'lowdb'
import { JSONFile } from 'lowdb/node'
import { isDigitsOnly, isValidCnpj, isValidCpf } from '../src/lib/document.ts'
import { reaisToCents } from '../src/lib/money.ts'
import {
  createSeedData,
  DEFAULT_DB_PATH,
  ensureDatabase,
  type MockDatabase,
  type MockNotification,
  type MockNotificationFrom,
  type MockTransactionCounterparty,
  type MockTransactionKind,
  type MockUser,
  type MockUserType,
} from './seed.ts'

export interface FieldError {
  field: string
  message: string
}

export interface ProblemDetails {
  type: string
  title: string
  status: number
  detail: string
  code: string
  errors?: FieldError[]
}

export interface PublicUser {
  id: number
  name: string
  email: string
  document: string
  type: MockUserType
}

export interface UserSearchResult {
  id: number
  name: string
  type: MockUserType
}

export interface PublicTransaction {
  id: number
  kind: MockTransactionKind
  value: number
  counterparty: MockTransactionCounterparty | null
  createdAt: string
}

export interface TransactionsSummary {
  month: string
  sent: number
  received: number
}

export interface PublicNotification {
  id: number
  type: 'transfer_received'
  transferId: number
  from: MockNotificationFrom
  value: number
  read: boolean
  createdAt: string
}

export interface MockServerOptions {
  dbPath?: string
  now?: () => Date
}

export interface MockServerInstance {
  db: Low<MockDatabase>
  listener: (req: IncomingMessage, res: ServerResponse) => void
}

const TOKEN_PREFIX = 'mock-token-'
const MAX_NAME_LENGTH = 100
const MAX_EMAIL_LENGTH = 254
const MIN_PASSWORD_LENGTH = 8
const MAX_PASSWORD_LENGTH = 100
const INITIAL_WALLET_BALANCE = 1000.0
const EMAIL_REGEX = /^[^@\s]+@[^@\s]+\.[^@\s]+$/

export function toPublicUser(user: MockUser): PublicUser {
  return {
    id: user.id,
    name: user.name,
    email: user.email,
    document: user.document,
    type: user.type,
  }
}

function toPublicNotification(
  notification: MockNotification,
): PublicNotification {
  return {
    id: notification.id,
    type: notification.type,
    transferId: notification.transferId,
    from: notification.from,
    value: notification.value,
    read: notification.read,
    createdAt: notification.createdAt,
  }
}

function nextId(items: ReadonlyArray<{ id: number }>): number {
  let max = 0
  for (const item of items) {
    if (typeof item.id === 'number' && item.id > max) {
      max = item.id
    }
  }
  return max + 1
}

function setCorsHeaders(res: ServerResponse): void {
  res.setHeader('Access-Control-Allow-Origin', '*')
  res.setHeader(
    'Access-Control-Allow-Methods',
    'GET, POST, PATCH, PUT, DELETE, OPTIONS',
  )
  res.setHeader(
    'Access-Control-Allow-Headers',
    'Content-Type, Authorization, X-Mock-Authorizer',
  )
}

export function sendJson(
  res: ServerResponse,
  status: number,
  payload: unknown,
): void {
  setCorsHeaders(res)
  res.statusCode = status
  res.setHeader('Content-Type', 'application/json; charset=utf-8')
  res.end(JSON.stringify(payload))
}

export function sendNoContent(res: ServerResponse): void {
  setCorsHeaders(res)
  res.statusCode = 204
  res.end()
}

export function sendProblem(
  res: ServerResponse,
  status: number,
  code: string,
  title: string,
  detail: string,
  errors?: FieldError[],
): void {
  const problem: ProblemDetails = {
    type: `https://dudupay.local/errors/${code}`,
    title,
    status,
    detail,
    code,
    ...(errors && errors.length > 0 ? { errors } : {}),
  }
  setCorsHeaders(res)
  res.statusCode = status
  res.setHeader('Content-Type', 'application/problem+json; charset=utf-8')
  res.end(JSON.stringify(problem))
}

async function readJsonBody(
  req: IncomingMessage,
  res: ServerResponse,
): Promise<Record<string, unknown> | null> {
  const chunks: Buffer[] = []
  for await (const chunk of req) {
    chunks.push(typeof chunk === 'string' ? Buffer.from(chunk) : chunk)
  }
  const raw = Buffer.concat(chunks).toString('utf-8').trim()
  if (raw.length === 0) {
    sendProblem(
      res,
      422,
      'validation_error',
      'Dados inválidos',
      'O corpo da requisição não pode ser vazio.',
    )
    return null
  }
  try {
    const parsed: unknown = JSON.parse(raw)
    if (
      typeof parsed !== 'object' ||
      parsed === null ||
      Array.isArray(parsed)
    ) {
      sendProblem(
        res,
        422,
        'validation_error',
        'Dados inválidos',
        'O corpo da requisição deve ser um objeto JSON válido.',
      )
      return null
    }
    return parsed as Record<string, unknown>
  } catch {
    sendProblem(
      res,
      422,
      'validation_error',
      'Dados inválidos',
      'O corpo da requisição contém JSON inválido.',
    )
    return null
  }
}

function authenticate(
  req: IncomingMessage,
  res: ServerResponse,
  db: Low<MockDatabase>,
): MockUser | null {
  const authHeader = req.headers.authorization
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    sendProblem(
      res,
      401,
      'unauthorized',
      'Não autenticado',
      'Token de autenticação ausente ou inválido.',
    )
    return null
  }

  const token = authHeader.slice('Bearer '.length).trim()
  if (!token.startsWith(TOKEN_PREFIX)) {
    sendProblem(
      res,
      401,
      'unauthorized',
      'Não autenticado',
      'Token de autenticação inválido.',
    )
    return null
  }

  const idPart = token.slice(TOKEN_PREFIX.length)
  if (!/^\d+$/.test(idPart)) {
    sendProblem(
      res,
      401,
      'unauthorized',
      'Não autenticado',
      'Token de autenticação inválido.',
    )
    return null
  }

  const userId = Number.parseInt(idPart, 10)
  const user = db.data.users.find((u) => u.id === userId)
  if (!user) {
    sendProblem(
      res,
      401,
      'unauthorized',
      'Não autenticado',
      'Usuário do token não encontrado.',
    )
    return null
  }

  return user
}

function validateName(name: string, errors: FieldError[]): void {
  if (name.length === 0) {
    errors.push({ field: 'name', message: 'Informe o nome completo.' })
  } else if (name.length > MAX_NAME_LENGTH) {
    errors.push({
      field: 'name',
      message: `O nome deve ter no máximo ${MAX_NAME_LENGTH} caracteres.`,
    })
  }
}

function validateEmail(email: string, errors: FieldError[]): void {
  if (
    email.length === 0 ||
    email.length > MAX_EMAIL_LENGTH ||
    !EMAIL_REGEX.test(email)
  ) {
    errors.push({ field: 'email', message: 'Informe um e-mail válido.' })
  }
}

function validatePassword(password: string, errors: FieldError[]): void {
  if (
    password.length < MIN_PASSWORD_LENGTH ||
    password.length > MAX_PASSWORD_LENGTH
  ) {
    errors.push({
      field: 'password',
      message: `A senha deve ter entre ${MIN_PASSWORD_LENGTH} e ${MAX_PASSWORD_LENGTH} caracteres.`,
    })
  }
}

function parseUserType(rawType: unknown): MockUserType | null {
  if (rawType === 'common' || rawType === 'merchant') {
    return rawType
  }
  return null
}

function validateDocument(
  document: string,
  userType: MockUserType | null,
  errors: FieldError[],
): void {
  if (!isDigitsOnly(document)) {
    errors.push({
      field: 'document',
      message: 'O documento deve conter só dígitos.',
    })
    return
  }

  if (userType === 'common') {
    if (document.length !== 11) {
      errors.push({
        field: 'document',
        message: 'Usuário comum deve informar um CPF (11 dígitos).',
      })
    } else if (!isValidCpf(document)) {
      errors.push({ field: 'document', message: 'CPF inválido.' })
    }
    return
  }

  if (userType === 'merchant') {
    if (document.length !== 14) {
      errors.push({
        field: 'document',
        message: 'Lojista deve informar um CNPJ (14 dígitos).',
      })
    } else if (!isValidCnpj(document)) {
      errors.push({ field: 'document', message: 'CNPJ inválido.' })
    }
    return
  }

  if (!isValidCpf(document) && !isValidCnpj(document)) {
    errors.push({
      field: 'document',
      message: 'Informe um CPF ou CNPJ válido.',
    })
  }
}

async function handleLogin(
  req: IncomingMessage,
  res: ServerResponse,
  db: Low<MockDatabase>,
): Promise<void> {
  const body = await readJsonBody(req, res)
  if (!body) {
    return
  }

  const email =
    typeof body.email === 'string' ? body.email.trim().toLowerCase() : ''
  const password = typeof body.password === 'string' ? body.password : ''

  if (!email || !password) {
    sendProblem(
      res,
      401,
      'invalid_credentials',
      'Credenciais inválidas',
      'E-mail ou senha incorretos.',
    )
    return
  }

  const user = db.data.users.find(
    (u) => u.email.toLowerCase() === email && u.password === password,
  )

  if (!user) {
    sendProblem(
      res,
      401,
      'invalid_credentials',
      'Credenciais inválidas',
      'E-mail ou senha incorretos.',
    )
    return
  }

  sendJson(res, 200, {
    token: `${TOKEN_PREFIX}${user.id}`,
    user: toPublicUser(user),
  })
}

async function handleCreateUser(
  req: IncomingMessage,
  res: ServerResponse,
  db: Low<MockDatabase>,
  now: () => Date,
): Promise<void> {
  const body = await readJsonBody(req, res)
  if (!body) {
    return
  }

  const name = typeof body.name === 'string' ? body.name.trim() : ''
  const email =
    typeof body.email === 'string' ? body.email.trim().toLowerCase() : ''
  const document = typeof body.document === 'string' ? body.document : ''
  const password = typeof body.password === 'string' ? body.password : ''
  const userType = parseUserType(body.type)

  const errors: FieldError[] = []
  validateName(name, errors)
  validateEmail(email, errors)
  validateDocument(document, userType, errors)
  validatePassword(password, errors)
  if (userType === null) {
    errors.push({ field: 'type', message: 'Tipo de usuário inválido.' })
  }

  if (errors.length > 0 || userType === null) {
    sendProblem(
      res,
      422,
      'validation_error',
      'Dados inválidos',
      'Um ou mais campos estão inválidos.',
      errors,
    )
    return
  }

  const emailExists = db.data.users.some((u) => u.email.toLowerCase() === email)
  if (emailExists) {
    sendProblem(
      res,
      409,
      'email_taken',
      'E-mail já cadastrado',
      'Já existe uma conta cadastrada com este e-mail.',
      [{ field: 'email', message: 'Este e-mail já está em uso.' }],
    )
    return
  }

  const documentExists = db.data.users.some((u) => u.document === document)
  if (documentExists) {
    sendProblem(
      res,
      409,
      'document_taken',
      'Documento já cadastrado',
      'Já existe uma conta cadastrada com este documento.',
      [{ field: 'document', message: 'Este documento já está em uso.' }],
    )
    return
  }

  const newUserId = nextId(db.data.users)
  const newUser: MockUser = {
    id: newUserId,
    name,
    email,
    document,
    password,
    type: userType,
  }

  const newWalletId = nextId(db.data.wallets)
  const newTxId = nextId(db.data.transactions)
  const createdAt = now().toISOString()

  db.data.users.push(newUser)
  db.data.wallets.push({
    id: newWalletId,
    userId: newUserId,
    balance: INITIAL_WALLET_BALANCE,
  })
  db.data.transactions.push({
    id: newTxId,
    userId: newUserId,
    kind: 'welcome_credit',
    value: INITIAL_WALLET_BALANCE,
    counterparty: null,
    createdAt,
  })

  await db.write()
  sendJson(res, 201, toPublicUser(newUser))
}

function handleGetUsersSearch(
  req: IncomingMessage,
  res: ServerResponse,
  db: Low<MockDatabase>,
  url: URL,
): void {
  const currentUser = authenticate(req, res, db)
  if (!currentUser) {
    return
  }

  const rawSearch = url.searchParams.get('search') ?? ''
  const query = rawSearch.trim()
  if (query.length === 0) {
    sendJson(res, 200, [])
    return
  }

  const queryLower = query.toLowerCase()
  const found = db.data.users.find(
    (u) =>
      u.id !== currentUser.id &&
      (u.email.toLowerCase() === queryLower || u.document === query),
  )

  if (!found) {
    sendJson(res, 200, [])
    return
  }

  const result: UserSearchResult = {
    id: found.id,
    name: found.name,
    type: found.type,
  }
  sendJson(res, 200, [result])
}

function handleGetCurrentUser(
  req: IncomingMessage,
  res: ServerResponse,
  db: Low<MockDatabase>,
): void {
  const currentUser = authenticate(req, res, db)
  if (!currentUser) {
    return
  }
  sendJson(res, 200, toPublicUser(currentUser))
}

async function handlePatchCurrentUser(
  req: IncomingMessage,
  res: ServerResponse,
  db: Low<MockDatabase>,
): Promise<void> {
  const currentUser = authenticate(req, res, db)
  if (!currentUser) {
    return
  }

  const body = await readJsonBody(req, res)
  if (!body) {
    return
  }

  const errors: FieldError[] = []

  const hasName = body.name !== undefined
  const nextName =
    typeof body.name === 'string' ? body.name.trim() : currentUser.name
  if (hasName) {
    if (typeof body.name !== 'string') {
      errors.push({ field: 'name', message: 'Informe o nome completo.' })
    } else {
      validateName(nextName, errors)
    }
  }

  const hasEmail = body.email !== undefined
  const nextEmail =
    typeof body.email === 'string'
      ? body.email.trim().toLowerCase()
      : currentUser.email
  if (hasEmail) {
    if (typeof body.email !== 'string') {
      errors.push({ field: 'email', message: 'Informe um e-mail válido.' })
    } else {
      validateEmail(nextEmail, errors)
    }
  }

  const hasPassword =
    body.password !== undefined &&
    !(typeof body.password === 'string' && body.password.length === 0)
  let nextPassword = currentUser.password

  if (body.password !== undefined) {
    if (typeof body.password !== 'string') {
      errors.push({
        field: 'password',
        message: `A senha deve ter entre ${MIN_PASSWORD_LENGTH} e ${MAX_PASSWORD_LENGTH} caracteres.`,
      })
    } else {
      validatePassword(body.password, errors)
      nextPassword = body.password
    }
  }

  if (errors.length > 0) {
    sendProblem(
      res,
      422,
      'validation_error',
      'Dados inválidos',
      'Um ou mais campos estão inválidos.',
      errors,
    )
    return
  }

  if (hasPassword) {
    const currentPassword =
      typeof body.currentPassword === 'string' ? body.currentPassword : ''
    if (currentPassword !== currentUser.password) {
      sendProblem(
        res,
        422,
        'invalid_current_password',
        'Senha atual incorreta',
        'A senha atual informada não confere.',
        [{ field: 'currentPassword', message: 'Senha atual incorreta.' }],
      )
      return
    }
  }

  if (hasEmail) {
    const emailTaken = db.data.users.some(
      (u) => u.id !== currentUser.id && u.email.toLowerCase() === nextEmail,
    )
    if (emailTaken) {
      sendProblem(
        res,
        409,
        'email_taken',
        'E-mail já cadastrado',
        'Já existe outra conta cadastrada com este e-mail.',
        [{ field: 'email', message: 'Este e-mail já está em uso.' }],
      )
      return
    }
  }

  currentUser.name = nextName
  currentUser.email = nextEmail
  currentUser.password = nextPassword

  await db.write()
  sendJson(res, 200, toPublicUser(currentUser))
}

function handleGetCurrentWallet(
  req: IncomingMessage,
  res: ServerResponse,
  db: Low<MockDatabase>,
): void {
  const currentUser = authenticate(req, res, db)
  if (!currentUser) {
    return
  }

  const wallet = db.data.wallets.find((w) => w.userId === currentUser.id)
  sendJson(res, 200, {
    userId: currentUser.id,
    balance: wallet ? wallet.balance : 0.0,
  })
}

function handleGetCurrentTransactions(
  req: IncomingMessage,
  res: ServerResponse,
  db: Low<MockDatabase>,
  url: URL,
): void {
  const currentUser = authenticate(req, res, db)
  if (!currentUser) {
    return
  }

  const rawLimit = url.searchParams.get('limit')
  const parsedLimit =
    rawLimit !== null ? Number.parseInt(rawLimit, 10) : Number.NaN
  const limit =
    Number.isInteger(parsedLimit) && parsedLimit > 0 ? parsedLimit : 20

  const userTransactions = db.data.transactions
    .filter((t) => t.userId === currentUser.id)
    .sort((a, b) => {
      const timeDiff = Date.parse(b.createdAt) - Date.parse(a.createdAt)
      return timeDiff !== 0 ? timeDiff : b.id - a.id
    })
    .slice(0, limit)
    .map((t): PublicTransaction => ({
      id: t.id,
      kind: t.kind,
      value: t.value,
      counterparty: t.counterparty,
      createdAt: t.createdAt,
    }))

  sendJson(res, 200, userTransactions)
}

function handleGetTransactionsSummary(
  req: IncomingMessage,
  res: ServerResponse,
  db: Low<MockDatabase>,
  now: () => Date,
): void {
  const currentUser = authenticate(req, res, db)
  if (!currentUser) {
    return
  }

  const currentDate = now()
  const year = currentDate.getUTCFullYear()
  const monthNumber = String(currentDate.getUTCMonth() + 1).padStart(2, '0')
  const month = `${year}-${monthNumber}`
  const prefix = `${month}-`

  let sentCents = 0
  let receivedCents = 0

  for (const tx of db.data.transactions) {
    if (tx.userId !== currentUser.id || !tx.createdAt.startsWith(prefix)) {
      continue
    }
    if (tx.kind === 'sent') {
      sentCents += reaisToCents(tx.value)
    } else if (tx.kind === 'received') {
      receivedCents += reaisToCents(tx.value)
    }
  }

  const summary: TransactionsSummary = {
    month,
    sent: sentCents / 100,
    received: receivedCents / 100,
  }
  sendJson(res, 200, summary)
}

async function handleTransfer(
  req: IncomingMessage,
  res: ServerResponse,
  db: Low<MockDatabase>,
  now: () => Date,
): Promise<void> {
  const currentUser = authenticate(req, res, db)
  if (!currentUser) {
    return
  }

  const body = await readJsonBody(req, res)
  if (!body) {
    return
  }

  const rawValue = body.value
  const rawPayer = body.payer
  const rawPayee = body.payee

  if (
    typeof rawValue !== 'number' ||
    !Number.isFinite(rawValue) ||
    reaisToCents(rawValue) <= 0
  ) {
    sendProblem(
      res,
      422,
      'invalid_value',
      'Valor inválido',
      'O valor da transferência deve ser maior que zero.',
      [{ field: 'value', message: 'Informe um valor maior que zero.' }],
    )
    return
  }

  if (
    typeof rawPayer !== 'number' ||
    !Number.isInteger(rawPayer) ||
    typeof rawPayee !== 'number' ||
    !Number.isInteger(rawPayee)
  ) {
    sendProblem(
      res,
      422,
      'validation_error',
      'Dados inválidos',
      'Os identificadores de pagador e recebedor devem ser inteiros.',
    )
    return
  }

  if (rawPayer !== currentUser.id) {
    sendProblem(
      res,
      403,
      'payer_mismatch',
      'Pagador inválido',
      'O pagador informado não corresponde ao usuário autenticado.',
    )
    return
  }

  if (rawPayer === rawPayee) {
    sendProblem(
      res,
      422,
      'same_user',
      'Destinatário inválido',
      'Não é possível transferir para a própria conta.',
      [{ field: 'payee', message: 'Escolha outro destinatário.' }],
    )
    return
  }

  const payerUser = db.data.users.find((u) => u.id === rawPayer)
  const payeeUser = db.data.users.find((u) => u.id === rawPayee)
  if (!payerUser || !payeeUser) {
    sendProblem(
      res,
      404,
      'user_not_found',
      'Usuário não encontrado',
      'Pagador ou recebedor não encontrado.',
    )
    return
  }

  if (payerUser.type === 'merchant') {
    sendProblem(
      res,
      422,
      'merchant_cannot_send',
      'Operação não permitida',
      'Usuários lojistas só podem receber transferências.',
    )
    return
  }

  let payerWallet = db.data.wallets.find((w) => w.userId === payerUser.id)
  if (!payerWallet) {
    payerWallet = {
      id: nextId(db.data.wallets),
      userId: payerUser.id,
      balance: 0.0,
    }
    db.data.wallets.push(payerWallet)
  }

  let payeeWallet = db.data.wallets.find((w) => w.userId === payeeUser.id)
  if (!payeeWallet) {
    payeeWallet = {
      id: nextId(db.data.wallets),
      userId: payeeUser.id,
      balance: 0.0,
    }
    db.data.wallets.push(payeeWallet)
  }

  const valueCents = reaisToCents(rawValue)
  const payerBalanceCents = reaisToCents(payerWallet.balance)
  if (payerBalanceCents < valueCents) {
    sendProblem(
      res,
      422,
      'insufficient_balance',
      'Saldo insuficiente',
      'O saldo disponível é menor que o valor da transferência.',
      [{ field: 'value', message: 'Saldo insuficiente' }],
    )
    return
  }

  const rawAuthorizerHeader = req.headers['x-mock-authorizer']
  const authorizerMode = (
    Array.isArray(rawAuthorizerHeader)
      ? (rawAuthorizerHeader[0] ?? '')
      : (rawAuthorizerHeader ?? '')
  )
    .trim()
    .toLowerCase()

  if (authorizerMode === 'deny') {
    sendProblem(
      res,
      403,
      'transfer_denied',
      'Transferência não autorizada',
      'O serviço autorizador externo negou a transferência.',
    )
    return
  }

  if (authorizerMode === 'down') {
    sendProblem(
      res,
      503,
      'authorizer_unavailable',
      'Autorizador indisponível',
      'O serviço autorizador externo está temporariamente indisponível.',
    )
    return
  }

  const normalizedValue = valueCents / 100
  const payeeBalanceCents = reaisToCents(payeeWallet.balance)

  payerWallet.balance = (payerBalanceCents - valueCents) / 100
  payeeWallet.balance = (payeeBalanceCents + valueCents) / 100

  const createdAt = now().toISOString()
  const transferId = nextId(db.data.transfers)
  const transfer = {
    id: transferId,
    value: normalizedValue,
    payer: payerUser.id,
    payee: payeeUser.id,
    createdAt,
  }
  db.data.transfers.push(transfer)

  const sentTxId = nextId(db.data.transactions)
  db.data.transactions.push({
    id: sentTxId,
    userId: payerUser.id,
    kind: 'sent',
    value: normalizedValue,
    counterparty: { id: payeeUser.id, name: payeeUser.name },
    createdAt,
  })

  const receivedTxId = nextId(db.data.transactions)
  db.data.transactions.push({
    id: receivedTxId,
    userId: payeeUser.id,
    kind: 'received',
    value: normalizedValue,
    counterparty: { id: payerUser.id, name: payerUser.name },
    createdAt,
  })

  const notificationId = nextId(db.data.notifications)
  db.data.notifications.push({
    id: notificationId,
    userId: payeeUser.id,
    type: 'transfer_received',
    transferId,
    from: { id: payerUser.id, name: payerUser.name },
    value: normalizedValue,
    read: false,
    createdAt,
  })

  await db.write()
  sendJson(res, 201, transfer)
}

function handleGetNotifications(
  req: IncomingMessage,
  res: ServerResponse,
  db: Low<MockDatabase>,
): void {
  const currentUser = authenticate(req, res, db)
  if (!currentUser) {
    return
  }

  const items = db.data.notifications
    .filter((n) => n.userId === currentUser.id)
    .sort((a, b) => {
      const timeDiff = Date.parse(b.createdAt) - Date.parse(a.createdAt)
      return timeDiff !== 0 ? timeDiff : b.id - a.id
    })
    .map(toPublicNotification)

  sendJson(res, 200, items)
}

async function handlePatchNotification(
  req: IncomingMessage,
  res: ServerResponse,
  db: Low<MockDatabase>,
  notificationId: number,
): Promise<void> {
  const currentUser = authenticate(req, res, db)
  if (!currentUser) {
    return
  }

  const body = await readJsonBody(req, res)
  if (!body) {
    return
  }

  if (typeof body.read !== 'boolean') {
    sendProblem(
      res,
      422,
      'validation_error',
      'Dados inválidos',
      'O campo read deve ser booleano.',
      [{ field: 'read', message: 'Informe um valor booleano.' }],
    )
    return
  }

  const notification = db.data.notifications.find(
    (n) => n.id === notificationId && n.userId === currentUser.id,
  )
  if (!notification) {
    sendProblem(
      res,
      404,
      'not_found',
      'Notificação não encontrada',
      'A notificação solicitada não foi encontrada.',
    )
    return
  }

  notification.read = body.read
  await db.write()
  sendJson(res, 200, toPublicNotification(notification))
}

async function handleReadAllNotifications(
  req: IncomingMessage,
  res: ServerResponse,
  db: Low<MockDatabase>,
): Promise<void> {
  const currentUser = authenticate(req, res, db)
  if (!currentUser) {
    return
  }

  let changed = false
  for (const notification of db.data.notifications) {
    if (notification.userId === currentUser.id && !notification.read) {
      notification.read = true
      changed = true
    }
  }

  if (changed) {
    await db.write()
  }
  sendNoContent(res)
}

export async function createMockServer(
  options: MockServerOptions = {},
): Promise<MockServerInstance> {
  const now = options.now ?? (() => new Date())
  const dbPath = ensureDatabase(options.dbPath ?? DEFAULT_DB_PATH, now())

  const adapter = new JSONFile<MockDatabase>(dbPath)
  const db = new Low<MockDatabase>(adapter, createSeedData(now()))
  await db.read()

  const jsonServerApp = createApp(db, { logger: false })

  const handleRequest = async (
    req: IncomingMessage,
    res: ServerResponse,
  ): Promise<void> => {
    setCorsHeaders(res)

    if (req.method === 'OPTIONS') {
      sendNoContent(res)
      return
    }

    const url = new URL(req.url ?? '/', 'http://localhost')
    const pathname = url.pathname
    const method = req.method ?? 'GET'

    await db.read()

    if (method === 'POST' && pathname === '/auth/login') {
      await handleLogin(req, res, db)
      return
    }

    if (method === 'POST' && pathname === '/users') {
      await handleCreateUser(req, res, db, now)
      return
    }

    if (method === 'GET' && pathname === '/users') {
      handleGetUsersSearch(req, res, db, url)
      return
    }

    if (method === 'GET' && pathname === '/users/me') {
      handleGetCurrentUser(req, res, db)
      return
    }

    if (method === 'PATCH' && pathname === '/users/me') {
      await handlePatchCurrentUser(req, res, db)
      return
    }

    if (method === 'GET' && pathname === '/wallets/me') {
      handleGetCurrentWallet(req, res, db)
      return
    }

    if (method === 'GET' && pathname === '/transactions/me') {
      handleGetCurrentTransactions(req, res, db, url)
      return
    }

    if (method === 'GET' && pathname === '/transactions/me/summary') {
      handleGetTransactionsSummary(req, res, db, now)
      return
    }

    if (method === 'POST' && pathname === '/transfer') {
      await handleTransfer(req, res, db, now)
      return
    }

    if (method === 'GET' && pathname === '/notifications') {
      handleGetNotifications(req, res, db)
      return
    }

    if (method === 'POST' && pathname === '/notifications/read-all') {
      await handleReadAllNotifications(req, res, db)
      return
    }

    const notificationMatch = /^\/notifications\/(\d+)$/.exec(pathname)
    if (method === 'PATCH' && notificationMatch) {
      const notificationId = Number.parseInt(notificationMatch[1] ?? '0', 10)
      await handlePatchNotification(req, res, db, notificationId)
      return
    }

    jsonServerApp.handler(req, res)
  }

  const listener = (req: IncomingMessage, res: ServerResponse): void => {
    void handleRequest(req, res).catch(() => {
      if (!res.headersSent) {
        sendProblem(
          res,
          500,
          'internal_error',
          'Erro interno',
          'Ocorreu um erro inesperado no servidor mock.',
        )
      }
    })
  }

  return { db, listener }
}
