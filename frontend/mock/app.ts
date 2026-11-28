import type { IncomingMessage, ServerResponse } from 'node:http'
import { createApp } from 'json-server/lib/app.js'
import { Low } from 'lowdb'
import { JSONFile } from 'lowdb/node'
import {
  createSeedData,
  DEFAULT_DB_PATH,
  ensureDatabase,
  type MockDatabase,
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

export interface MockServerOptions {
  dbPath?: string
  now?: () => Date
}

export interface MockServerInstance {
  db: Low<MockDatabase>
  listener: (req: IncomingMessage, res: ServerResponse) => void
}

const TOKEN_PREFIX = 'mock-token-'

export function toPublicUser(user: MockUser): PublicUser {
  return {
    id: user.id,
    name: user.name,
    email: user.email,
    document: user.document,
    type: user.type,
  }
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

    if (method === 'GET' && pathname === '/users') {
      const currentUser = authenticate(req, res, db)
      if (!currentUser) {
        return
      }
      sendJson(res, 200, [])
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
