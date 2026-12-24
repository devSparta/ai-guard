import { ApiError, createApiClient } from '../../api/client.ts'
import type { AuthUser, LoginRequest } from './auth.types.ts'

export function validUser(user: AuthUser): boolean {
  return !!user && typeof user.id === 'string' && !!user.id &&
    typeof user.email === 'string' && !!user.email &&
    (user.active === undefined || user.active === true) &&
    Array.isArray(user.roles) && user.roles.length > 0 &&
    user.roles.every(role => ['USER', 'SECURITY_ANALYST', 'ADMIN'].includes(role))
}

export async function openSession(
  credentials: LoginRequest,
  signal: AbortSignal,
  onChange: (user: AuthUser | null) => void,
  transport = fetch,
) {
  const anonymous = createApiClient(null, undefined, transport)
  const auth = await anonymous.request('post', '/auth/login', {
    signal,
    body: {
      email: credentials.email.trim(),
      organization: credentials.organization.trim(),
      password: credentials.password,
    },
  })
  signal.throwIfAborted()
  if (!validUser(auth.user) || typeof auth.access_token !== 'string' || !auth.access_token ||
      typeof auth.refresh_token !== 'string' || !auth.refresh_token) {
    throw new ApiError(0, 'INVALID_SESSION', 'Некорректная сессия.')
  }
  let ready = false
  const api = createApiClient(auth, next => {
    if (!ready || signal.aborted) return
    if (next && !validUser(next.user)) {
      api.dispose()
      onChange(null)
      throw new ApiError(403, 'INVALID_USER', 'Профиль недоступен.')
    }
    onChange(next?.user ?? null)
  }, transport)
  try {
    const user = await api.request('get', '/me', { signal })
    signal.throwIfAborted()
    if (!validUser(user) || user.id !== auth.user.id) {
      throw new ApiError(403, 'INVALID_USER', 'Профиль недоступен.')
    }
    ready = true
    return { user, api }
  } catch (error) {
    api.dispose()
    throw error
  }
}

export function loginError(error: unknown): string {
  if (error instanceof ApiError) {
    const id = error.requestId ? ' ID запроса: ' + error.requestId : ''
    if (error.status === 401) return 'Проверьте почту, пароль и организацию.' + id
    if (error.status === 403) return 'Доступ к профилю запрещён.' + id
    if (error.status === 429) return 'Слишком много попыток. Попробуйте позже.' + id
    if (error.status === 400) return 'Проверьте введённые данные.' + id
    if (error.code === 'INVALID_SESSION' || error.code === 'INVALID_RESPONSE')
      return 'Сервер вернул некорректный ответ.' + id
  }
  return 'Не удалось войти. Проверьте подключение к серверу.'
}
