export interface ApiHealthResponse {
  status: 'ok' | 'error'
  database: 'connected' | 'unavailable'
  timestamp: string
}

export interface RegisterUserInput {
  name: string
  email: string
  password: string
}

export interface RegisteredUser {
  id: string
  name: string
  email: string
  createdAt: string
  updatedAt: string
}

export interface LoginCredentials {
  email: string
  password: string
}

export type ApiErrorKind =
  | 'aborted'
  | 'configuration'
  | 'http'
  | 'invalid-response'
  | 'network'
  | 'timeout'

interface ApiErrorOptions {
  backendReachable?: boolean
  health?: ApiHealthResponse
  statusCode?: number
}

export class ApiRequestError extends Error {
  readonly backendReachable: boolean
  readonly health?: ApiHealthResponse
  readonly kind: ApiErrorKind
  readonly statusCode?: number

  constructor(message: string, kind: ApiErrorKind, options: ApiErrorOptions = {}) {
    super(message)
    this.name = 'ApiRequestError'
    this.kind = kind
    this.backendReachable = options.backendReachable ?? false
    this.health = options.health
    this.statusCode = options.statusCode
  }
}

const requestTimeoutMs = 8000
let csrfToken: string | null = null
let csrfTokenRequest: Promise<string> | null = null
let refreshRequest: Promise<boolean> | null = null

function getApiBaseUrl(): string {
  const apiBaseUrl = import.meta.env.VITE_API_BASE_URL?.trim().replace(/\/+$/, '')
  if (!apiBaseUrl) {
    throw new ApiRequestError(
      'VITE_API_BASE_URL is not configured. Set it in apps/frontend/.env.',
      'configuration',
    )
  }
  try {
    const parsedBaseUrl = new URL(apiBaseUrl)
    if (!['http:', 'https:'].includes(parsedBaseUrl.protocol)) {
      throw new Error('Unsupported protocol')
    }
  } catch {
    throw new ApiRequestError(
      'VITE_API_BASE_URL must be a valid HTTP or HTTPS URL.',
      'configuration',
    )
  }

  return apiBaseUrl
}

export function getGitHubOAuthUrl(): string {
  return `${getApiBaseUrl()}/auth/github`
}

function isApiHealthResponse(value: unknown): value is ApiHealthResponse {
  if (typeof value !== 'object' || value === null) {
    return false
  }

  const response = value as Record<string, unknown>
  return (
    (response['status'] === 'ok' || response['status'] === 'error') &&
    (response['database'] === 'connected' ||
      response['database'] === 'unavailable') &&
    typeof response['timestamp'] === 'string'
  )
}

function isRegisteredUser(value: unknown): value is RegisteredUser {
  if (typeof value !== 'object' || value === null) {
    return false
  }

  const user = value as Record<string, unknown>
  return (
    typeof user['id'] === 'string' &&
    typeof user['name'] === 'string' &&
    typeof user['email'] === 'string' &&
    typeof user['createdAt'] === 'string' &&
    typeof user['updatedAt'] === 'string'
  )
}

function getResponseErrorMessage(payload: unknown, fallback: string): string {
  if (typeof payload !== 'object' || payload === null) {
    return fallback
  }

  const message = (payload as Record<string, unknown>)['message']
  if (typeof message === 'string') {
    return message
  }
  if (Array.isArray(message) && message.every((item) => typeof item === 'string')) {
    return message.join('. ')
  }

  return fallback
}

async function authRequest(
  path: string,
  init: RequestInit = {},
): Promise<{ response: Response; payload: unknown }> {
  const apiBaseUrl = getApiBaseUrl()
  const controller = new AbortController()
  const timeout = setTimeout(() => controller.abort(), requestTimeoutMs)

  try {
    let response: Response
    const headers = new Headers(init.headers)
    headers.set('Accept', 'application/json')
    try {
      response = await fetch(`${apiBaseUrl}${path}`, {
        ...init,
        credentials: 'include',
        headers,
        signal: controller.signal,
      })
    } catch {
      if (controller.signal.aborted) {
        throw new ApiRequestError('The authentication request timed out.', 'timeout')
      }
      throw new ApiRequestError(
        'The backend API could not be reached. Check that it is running.',
        'network',
      )
    }

    try {
      return { response, payload: await response.json() }
    } catch {
      if (controller.signal.aborted) {
        throw new ApiRequestError('The authentication request timed out.', 'timeout')
      }
      throw new ApiRequestError(
        'The backend returned an invalid authentication response.',
        'invalid-response',
        { backendReachable: true, statusCode: response.status },
      )
    }
  } finally {
    clearTimeout(timeout)
  }
}

function assertAuthResponseOk(
  response: Response,
  payload: unknown,
  fallback: string,
): void {
  if (!response.ok) {
    throw new ApiRequestError(
      getResponseErrorMessage(payload, fallback),
      'http',
      { backendReachable: true, statusCode: response.status },
    )
  }
}

function getUserFromPayload(payload: unknown): RegisteredUser {
  if (!isRegisteredUser(payload)) {
    throw new ApiRequestError(
      'The backend returned an invalid user profile.',
      'invalid-response',
      { backendReachable: true },
    )
  }
  return payload
}

async function getCsrfToken(): Promise<string> {
  if (csrfToken) {
    return csrfToken
  }
  if (csrfTokenRequest) {
    return csrfTokenRequest
  }

  csrfTokenRequest = (async () => {
    const { response, payload } = await authRequest('/auth/csrf')
    assertAuthResponseOk(response, payload, 'Unable to initialize secure requests.')

    if (
      typeof payload !== 'object' ||
      payload === null ||
      typeof (payload as Record<string, unknown>)['csrfToken'] !== 'string'
    ) {
      throw new ApiRequestError(
        'The backend returned an invalid CSRF token response.',
        'invalid-response',
        { backendReachable: true },
      )
    }

    csrfToken = (payload as { csrfToken: string }).csrfToken
    return csrfToken
  })()

  try {
    return await csrfTokenRequest
  } finally {
    csrfTokenRequest = null
  }
}

async function performRefresh(): Promise<boolean> {
  const token = await getCsrfToken()
  const { response, payload } = await authRequest('/auth/refresh', {
    method: 'POST',
    headers: { 'X-CSRF-Token': token },
  })

  if (response.status === 401) {
    csrfToken = null
    return false
  }
  assertAuthResponseOk(response, payload, 'The session could not be refreshed.')
  getUserFromPayload(payload)
  return true
}

function refreshSession(): Promise<boolean> {
  refreshRequest ??= performRefresh().finally(() => {
    refreshRequest = null
  })
  return refreshRequest
}

export async function loginUser(
  credentials: LoginCredentials,
): Promise<RegisteredUser> {
  const token = await getCsrfToken()
  const { response, payload } = await authRequest('/auth/login', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'X-CSRF-Token': token,
    },
    body: JSON.stringify(credentials),
  })

  assertAuthResponseOk(response, payload, 'Unable to sign in.')
  return getUserFromPayload(payload)
}

export async function getCurrentUser(): Promise<RegisteredUser | null> {
  await getCsrfToken()
  let result = await authRequest('/auth/me')

  if (result.response.status === 401) {
    if (!(await refreshSession())) {
      return null
    }
    result = await authRequest('/auth/me')
  }

  if (result.response.status === 401) {
    return null
  }
  assertAuthResponseOk(result.response, result.payload, 'Unable to load your profile.')
  return getUserFromPayload(result.payload)
}

export async function logoutUser(): Promise<void> {
  let token = await getCsrfToken()
  let result = await authRequest('/auth/logout', {
    method: 'POST',
    headers: { 'X-CSRF-Token': token },
  })

  if (result.response.status === 401) {
    if (!(await refreshSession())) {
      csrfToken = null
      return
    }

    token = await getCsrfToken()
    result = await authRequest('/auth/logout', {
      method: 'POST',
      headers: { 'X-CSRF-Token': token },
    })
  }

  assertAuthResponseOk(result.response, result.payload, 'Unable to sign out.')
  csrfToken = null
}

export async function getApiHealth(
  signal?: AbortSignal,
): Promise<ApiHealthResponse> {
  const apiBaseUrl = getApiBaseUrl()

  const controller = new AbortController()
  const handleExternalAbort = () => controller.abort(signal?.reason)
  signal?.addEventListener('abort', handleExternalAbort, { once: true })
  if (signal?.aborted) {
    handleExternalAbort()
  }

  const timeout = setTimeout(() => controller.abort(), requestTimeoutMs)

  try {
    let response: Response
    try {
      response = await fetch(`${apiBaseUrl}/health`, {
        headers: { Accept: 'application/json' },
        signal: controller.signal,
      })
    } catch {
      if (signal?.aborted) {
        throw new ApiRequestError('Health check was cancelled.', 'aborted')
      }
      if (controller.signal.aborted) {
        throw new ApiRequestError(
          'The backend health check timed out.',
          'timeout',
        )
      }
      throw new ApiRequestError(
        'The backend API could not be reached. Check that it is running.',
        'network',
      )
    }

    let payload: unknown
    try {
      payload = await response.json()
    } catch {
      if (signal?.aborted) {
        throw new ApiRequestError('Health check was cancelled.', 'aborted')
      }
      if (controller.signal.aborted) {
        throw new ApiRequestError(
          'The backend health check timed out.',
          'timeout',
        )
      }
      throw new ApiRequestError(
        'The backend returned an invalid health response.',
        'invalid-response',
        { backendReachable: true, statusCode: response.status },
      )
    }

    if (!isApiHealthResponse(payload)) {
      throw new ApiRequestError(
        'The backend returned an invalid health response.',
        'invalid-response',
        { backendReachable: true, statusCode: response.status },
      )
    }

    if (!response.ok || payload.status !== 'ok') {
      throw new ApiRequestError(
        payload.database === 'unavailable'
          ? 'The backend is reachable, but PostgreSQL is unavailable.'
          : `The backend health check failed (HTTP ${response.status}).`,
        'http',
        {
          backendReachable: true,
          health: payload,
          statusCode: response.status,
        },
      )
    }

    return payload
  } finally {
    clearTimeout(timeout)
    signal?.removeEventListener('abort', handleExternalAbort)
  }
}

export async function registerUser(
  input: RegisterUserInput,
): Promise<RegisteredUser> {
  const apiBaseUrl = getApiBaseUrl()
  const controller = new AbortController()
  const timeout = setTimeout(() => controller.abort(), requestTimeoutMs)

  try {
    let response: Response
    try {
      response = await fetch(`${apiBaseUrl}/auth/register`, {
        method: 'POST',
        headers: {
          Accept: 'application/json',
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(input),
        signal: controller.signal,
      })
    } catch {
      if (controller.signal.aborted) {
        throw new ApiRequestError(
          'The registration request timed out.',
          'timeout',
        )
      }
      throw new ApiRequestError(
        'The backend API could not be reached. Check that it is running.',
        'network',
      )
    }

    let payload: unknown
    try {
      payload = await response.json()
    } catch {
      if (controller.signal.aborted) {
        throw new ApiRequestError(
          'The registration request timed out.',
          'timeout',
        )
      }
      throw new ApiRequestError(
        'The backend returned an invalid registration response.',
        'invalid-response',
        { backendReachable: true, statusCode: response.status },
      )
    }

    if (!response.ok) {
      throw new ApiRequestError(
        getResponseErrorMessage(payload, 'Registration could not be completed.'),
        'http',
        { backendReachable: true, statusCode: response.status },
      )
    }

    if (!isRegisteredUser(payload)) {
      throw new ApiRequestError(
        'The backend returned an invalid registration response.',
        'invalid-response',
        { backendReachable: true, statusCode: response.status },
      )
    }

    return payload
  } finally {
    clearTimeout(timeout)
  }
}
