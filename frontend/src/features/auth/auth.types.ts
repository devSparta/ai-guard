import type { components } from '@/types/api'

export type LoginRequest =
  components['schemas']['LoginRequest']

export type AuthResponse =
  components['schemas']['AuthResponse']

export type AuthUser =
  components['schemas']['User']

export type RefreshRequest =
  components['schemas']['Refresh']

export type LogoutResponse =
  components['schemas']['OK']

export type AuthRole =
  AuthUser['roles'][number]

export interface DemoSession {
  mode: 'demo'
  startedAt: string
}

export type AuthState =
  | {
      status: 'unauthenticated'
    }
  | {
      status: 'authenticated'
      session: DemoSession | { mode: 'server'; user: AuthUser; api: ReturnType<typeof import('../../api/client').createApiClient> }
    }

export interface LoginFormErrors {
  email?: string
  password?: string
  organization?: string
}
