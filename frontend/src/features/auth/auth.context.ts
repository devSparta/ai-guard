import { createContext } from 'react'

import type {
  AuthState,
} from './auth.types'

export interface AuthContextValue {
  state: AuthState
  login: (input: import('./auth.types').LoginRequest) => Promise<void>
  notice: string
  user: import('./auth.types').AuthUser | null
  api: ReturnType<typeof import('../../api/client').createApiClient> | null
  isAuthenticated: boolean
  isDemo: boolean
  loginDemo: () => void
  logout: () => void
}

export const AuthContext =
  createContext<AuthContextValue | null>(null)
