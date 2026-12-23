import { useRef, useState, useEffect, type ReactNode } from 'react'
import { AuthContext } from './auth.context'
import { readAuthState, clearDemoSession, saveDemoSession } from './auth.storage'
import type { AuthState, DemoSession, LoginRequest } from './auth.types'
import { openSession } from './auth.api'

export function AuthProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<AuthState>(readAuthState)
  const [notice, setNotice] = useState('')
  const attempt = useRef<AbortController | null>(null)
  const active = useRef<Awaited<ReturnType<typeof openSession>> | null>(null)

  useEffect(() => () => {
    attempt.current?.abort()
    active.current?.api.dispose()
  }, [])

  function reset() {
    attempt.current?.abort()
    attempt.current = null
    active.current?.api.dispose()
    active.current = null
    clearDemoSession()
    setNotice('')
    setState({ status: 'unauthenticated' })
  }

  async function login(input: LoginRequest) {
    reset()
    const controller = new AbortController()
    attempt.current = controller
    const result = await openSession(input, controller.signal, user => {
      if (attempt.current !== controller) return
      if (!user) {
        reset()
        setNotice('Сессия завершена. Войдите снова.')
        return
      }
      setState({ status: 'authenticated', session: { mode: 'server', user, api: active.current!.api } })
    })
    if (controller.signal.aborted) {
      result.api.dispose()
      return
    }
    active.current = result
    setState({ status: 'authenticated', session: { mode: 'server', user: result.user, api: result.api } })
  }

  function loginDemo() {
    reset()
    const session: DemoSession = { mode: 'demo', startedAt: new Date().toISOString() }
    saveDemoSession(session)
    setState({ status: 'authenticated', session })
  }

  async function logout() {
    const previous = active.current
    active.current = null
    reset()
    if (!previous) return
    const controller = new AbortController()
    attempt.current = controller
    try {
      const result = await previous.api.request('post', '/auth/logout', {
        signal: AbortSignal.any([controller.signal, AbortSignal.timeout(8000)]),
      })
      if (!result.ok) throw new Error()
    } catch {
      if (!controller.signal.aborted) setNotice('Вы вышли на этом устройстве. Сервер не подтвердил выход.')
    } finally {
      previous.api.dispose()
    }
  }

  const session = state.status === 'authenticated' ? state.session : null
  return (
    <AuthContext.Provider value={{
      state, login, loginDemo, logout, notice,
      isAuthenticated: !!session,
      isDemo: session?.mode === 'demo',
      user: session?.mode === 'server' ? session.user : null,
      api: session?.mode === 'server' ? session.api : null,
    }}>
      {children}
    </AuthContext.Provider>
  )
}
