import { createContext } from 'react'

import type {
  AuthState,
} from './auth.types'

export interface AuthContextValue {
  state: AuthState
  isAuthenticated: boolean
  isDemo: boolean
  loginDemo: () => void
  logout: () => void
}

export const AuthContext =
  createContext<AuthContextValue | null>(null)
