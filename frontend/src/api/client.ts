import type { components, paths } from '../types/api.ts'

type Path = keyof paths
type Method = 'get' | 'post' | 'put' | 'patch' | 'delete'
type Allowed<P extends Path> = {
  [M in Method]: [NonNullable<paths[P][M]>] extends [never] ? never : M
}[Method]
type Json<T> = T extends { content: { 'application/json': infer Data } } ? Data : never
type Result<T> = T extends { responses: infer R } ? Json<R[keyof R & (200 | 201)]> : never
type Options<T> = { signal?: AbortSignal } &
  (T extends { parameters: { path: infer P } } ? { path: P } : { path?: never }) &
  (T extends { parameters: { query?: infer Q } } ? { query?: Q } : { query?: never }) &
  (T extends { requestBody: infer B } ? { body: Json<B> } : { body?: never })

type Session = components['schemas']['AuthResponse']
type Transport = typeof fetch

export class ApiError extends Error {
  status: number
  code: string
  requestId?: string
  retryAfterSeconds?: number
  details?: unknown

  constructor(status: number, code: string, message: string) {
    super(message)
    this.name = 'ApiError'
    this.status = status
    this.code = code
  }
}

function record(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value)
}

async function decode(response: Response) {
  const raw = await response.text()
  let data: unknown
  try {
    data = JSON.parse(raw)
  } catch {
    // Прокси может вернуть HTML или пустой ответ.
  }
  if (response.ok && record(data)) return data
  const error = record(data) && record(data.error) ? data.error : {}
  const failure = new ApiError(
    response.status,
    typeof error.code === 'string' ? error.code : response.ok ? 'INVALID_RESPONSE' : 'HTTP_ERROR',
    typeof error.message === 'string' ? error.message : 'Не удалось получить ответ API.',
  )
  failure.requestId = typeof error.request_id === 'string'
    ? error.request_id : response.headers.get('X-Request-ID') ?? undefined
  failure.details = error.details
  const retry = response.headers.get('Retry-After')
  if (retry && /^\d+$/.test(retry)) failure.retryAfterSeconds = Number(retry)
  throw failure
}

type Params = { path?: object; query?: object; body?: unknown; signal?: AbortSignal }

function urlFor(template: Path, options: Params) {
  const params: Record<string, unknown> = { ...options.path }
  const path = template.replace(/\{(\w+)\}/g, (_, key: string) => {
    const id = params[key]
    if (typeof id !== 'string' || !id || id === '.' || id === '..') {
      throw new TypeError('Некорректный параметр пути ' + key)
    }
    return encodeURIComponent(id)
  })
  const query = new URLSearchParams()
  for (const [key, value] of Object.entries(options.query ?? {})) {
    if (value != null) query.set(key, String(value))
  }
  return '/api/v1' + path + (query.size ? '?' + query : '')
}

// Один клиент на сеанс. При выходе dispose отменяет незавершённые запросы.
export function createApiClient(
  initial: Session | null = null,
  onSession: (session: Session | null) => void = () => {},
  transport: Transport = fetch,
) {
  let session = initial
  let refreshing: Promise<void> | undefined
  const lifetime = new AbortController()

  async function send(method: Method, path: Path, options: Params, token?: string) {
    const url = urlFor(path, options)
    const headers = new Headers({ Accept: 'application/json' })
    if (token) headers.set('Authorization', 'Bearer ' + token)
    if (options.body !== undefined) headers.set('Content-Type', 'application/json')
    const signal = AbortSignal.any([
      lifetime.signal, AbortSignal.timeout(90000), ...(options.signal ? [options.signal] : []),
    ])
    try {
      signal.throwIfAborted()
      return await decode(await transport(url, {
        method: method.toUpperCase(), headers, signal, redirect: 'error',
        credentials: 'omit', cache: 'no-store', body: JSON.stringify(options.body),
      }))
    } catch (error) {
      signal.throwIfAborted()
      if (error instanceof ApiError) throw error
      throw new ApiError(0, 'NETWORK_ERROR', 'Нет соединения с сервером.')
    }
  }

  function expire() {
    session = null
    lifetime.abort()
    onSession(null)
  }

  async function rotate(previous: Session) {
    try {
      const data = await send('post', '/auth/refresh', {
        body: { refresh_token: previous.refresh_token },
      })
      lifetime.signal.throwIfAborted()
      if (!record(data.user) || data.user.id !== previous.user.id ||
          !Array.isArray(data.user.roles) || typeof data.user.email !== 'string' ||
          typeof data.access_token !== 'string' || !data.access_token ||
          typeof data.refresh_token !== 'string' || !data.refresh_token) {
        throw new ApiError(0, 'INVALID_SESSION', 'Сервер вернул некорректную сессию.')
      }
      session = data as Session
      onSession(session)
    } catch (error) {
      if (error instanceof ApiError &&
          ([401, 403].includes(error.status) || error.code === 'INVALID_SESSION')) expire()
      throw error
    }
  }

  async function request<P extends Path, M extends Allowed<P>>(
    method: M, path: P, options: Options<paths[P][M]>,
  ): Promise<Result<paths[P][M]>> {
    const previous = session
    const anonymous = path === '/auth/login' || path === '/auth/refresh'
    if (!anonymous && !previous) throw new ApiError(401, 'NO_SESSION', 'Войдите в систему.')
    try {
      return await send(method, path, options, anonymous ? undefined : previous?.access_token) as Result<paths[P][M]>
    } catch (error) {
      if (!(error instanceof ApiError) || error.status !== 401 || !previous ||
          anonymous || path === '/auth/logout' || !session) throw error
      options.signal?.throwIfAborted()
      if (session === previous) {
        refreshing ??= rotate(previous).finally(() => { refreshing = undefined })
        await refreshing
      }
      lifetime.signal.throwIfAborted()
      const current = session
      try {
        return await send(method, path, options, current.access_token) as Result<paths[P][M]>
      } catch (retryError) {
        if (retryError instanceof ApiError && retryError.status === 401 && session === current) expire()
        throw retryError
      }
    }
  }

  return { request, dispose() { session = null; lifetime.abort() } }
}
