import { ApiError, type ProblemDetails } from './api-error'
import { getToken } from './token-storage'

const DEFAULT_API_URL = 'http://localhost:3000'

type UnauthorizedListener = () => void

const unauthorizedListeners = new Set<UnauthorizedListener>()

export function getApiBaseUrl(): string {
  const configured = import.meta.env.VITE_API_URL
  const base =
    typeof configured === 'string' && configured.trim().length > 0
      ? configured.trim()
      : DEFAULT_API_URL
  return base.replace(/\/+$/, '')
}

export function onUnauthorized(listener: UnauthorizedListener): () => void {
  unauthorizedListeners.add(listener)
  return () => {
    unauthorizedListeners.delete(listener)
  }
}

function notifyUnauthorized(): void {
  for (const listener of unauthorizedListeners) {
    listener()
  }
}

export interface HttpRequestOptions {
  method?: 'GET' | 'POST' | 'PATCH' | 'PUT' | 'DELETE'
  body?: unknown
  headers?: Record<string, string>
  auth?: boolean
  signal?: AbortSignal
}

function isProblemDetailsPayload(value: unknown): value is ProblemDetails {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) {
    return false
  }
  const candidate = value as Record<string, unknown>
  return typeof candidate.code === 'string' && candidate.code.length > 0
}

export async function httpRequest<T>(
  path: string,
  options: HttpRequestOptions = {},
): Promise<T> {
  const url = path.startsWith('http')
    ? path
    : `${getApiBaseUrl()}${path.startsWith('/') ? path : `/${path}`}`

  const headers = new Headers(options.headers)
  const useAuth = options.auth !== false
  const token = useAuth ? getToken() : null
  const hadToken = token !== null

  if (token) {
    headers.set('Authorization', `Bearer ${token}`)
  }

  let body: string | undefined
  if (options.body !== undefined) {
    if (!headers.has('Content-Type')) {
      headers.set('Content-Type', 'application/json')
    }
    body = JSON.stringify(options.body)
  }

  let response: Response
  try {
    response = await fetch(url, {
      method: options.method ?? 'GET',
      headers,
      body,
      signal: options.signal,
    })
  } catch (err) {
    if (
      options.signal?.aborted ||
      (err instanceof DOMException && err.name === 'AbortError')
    ) {
      throw err
    }
    throw ApiError.network()
  }

  if (response.ok) {
    if (response.status === 204) {
      return undefined as T
    }
    const text = await response.text()
    if (text.trim().length === 0) {
      return undefined as T
    }
    return JSON.parse(text) as T
  }

  if (response.status === 401 && hadToken && getToken() === token) {
    notifyUnauthorized()
  }

  try {
    const raw = await response.json()
    if (isProblemDetailsPayload(raw)) {
      throw ApiError.fromProblemDetails({
        ...raw,
        status: typeof raw.status === 'number' ? raw.status : response.status,
      })
    }
  } catch (err) {
    if (err instanceof ApiError) {
      throw err
    }
  }

  throw ApiError.unknown(response.status)
}

export const httpClient = {
  get<T>(path: string, options?: Omit<HttpRequestOptions, 'method' | 'body'>) {
    return httpRequest<T>(path, { ...options, method: 'GET' })
  },
  post<T>(
    path: string,
    body?: unknown,
    options?: Omit<HttpRequestOptions, 'method' | 'body'>,
  ) {
    return httpRequest<T>(path, { ...options, method: 'POST', body })
  },
  patch<T>(
    path: string,
    body?: unknown,
    options?: Omit<HttpRequestOptions, 'method' | 'body'>,
  ) {
    return httpRequest<T>(path, { ...options, method: 'PATCH', body })
  },
  put<T>(
    path: string,
    body?: unknown,
    options?: Omit<HttpRequestOptions, 'method' | 'body'>,
  ) {
    return httpRequest<T>(path, { ...options, method: 'PUT', body })
  },
  delete<T>(
    path: string,
    options?: Omit<HttpRequestOptions, 'method' | 'body'>,
  ) {
    return httpRequest<T>(path, { ...options, method: 'DELETE' })
  },
}
