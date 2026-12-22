import {
  useState,
} from 'react'

import type {
  ReactNode,
} from 'react'

import {
  AuthContext,
} from './auth.context'

import {
  readAuthState,
  saveDemoSession,
  clearDemoSession,
} from './auth.storage'

import type {
  AuthState,
  DemoSession,
} from './auth.types'

interface AuthProviderProps {
  children: ReactNode
}

export function AuthProvider({
  children,
}: AuthProviderProps) {
  const [state, setState] =
    useState<AuthState>(readAuthState)

  const isAuthenticated =
    state.status === 'authenticated'

  const isDemo =
    state.status === 'authenticated' &&
    state.session.mode === 'demo'

  function loginDemo(): void {
    const session: DemoSession = {
      mode: 'demo',
      startedAt: new Date().toISOString(),
    }

    saveDemoSession(session)

    setState({
      status: 'authenticated',
      session,
    })
  }

  function logout(): void {
    clearDemoSession()

    setState({
      status: 'unauthenticated',
    })
  }

  return (
    <AuthContext.Provider
      value={{
        state,
        isAuthenticated,
        isDemo,
        loginDemo,
        logout,
      }}
    >
      {children}
    </AuthContext.Provider>
  )
}
