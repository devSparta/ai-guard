import { createContext } from 'react'

import type { components } from '@/types/api'

export type UserRole =
  components['schemas']['AuthResponse']['user']['roles'][number]

export const ROLE_LABELS: Record<UserRole, string> = {
  USER: 'Пользователь',
  SECURITY_ANALYST: 'Аналитик',
  ADMIN: 'Администратор',
}

export const DEMO_ROLES: UserRole[] = [
  'USER',
  'SECURITY_ANALYST',
  'ADMIN',
]

export interface DemoProfileContextValue {
  role: UserRole
  setRole: (role: UserRole) => void
  canViewSecurity: boolean
  canManagePolicies: boolean
}

export const DemoProfileContext =
  createContext<DemoProfileContextValue | null>(null)