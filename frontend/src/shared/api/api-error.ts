export interface FieldError {
  field: string
  message: string
}

export interface ProblemDetails {
  type?: string
  title?: string
  status: number
  detail?: string
  code: string
  errors?: FieldError[]
}

export class ApiError extends Error {
  readonly status: number
  readonly code: string
  readonly title: string
  readonly detail: string
  readonly errors: readonly FieldError[]

  constructor(params: {
    status: number
    code: string
    title: string
    detail: string
    errors?: readonly FieldError[]
  }) {
    super(params.detail || params.title || params.code)
    this.name = 'ApiError'
    this.status = params.status
    this.code = params.code
    this.title = params.title
    this.detail = params.detail
    this.errors = params.errors ? [...params.errors] : []
  }

  static fromProblemDetails(problem: ProblemDetails): ApiError {
    const title = problem.title ?? 'Erro na requisição'
    const detail = problem.detail ?? title
    return new ApiError({
      status: problem.status,
      code: problem.code,
      title,
      detail,
      errors: problem.errors ?? [],
    })
  }

  static network(
    detail = 'Não foi possível conectar ao servidor. Tente novamente.',
  ): ApiError {
    return new ApiError({
      status: 0,
      code: 'network_error',
      title: 'Erro de conexão',
      detail,
    })
  }

  static unknown(
    status: number,
    detail = 'Ocorreu um erro inesperado ao processar a requisição.',
  ): ApiError {
    return new ApiError({
      status,
      code: 'unknown_error',
      title: 'Erro inesperado',
      detail,
    })
  }
}

export function isApiError(value: unknown): value is ApiError {
  return value instanceof ApiError
}
