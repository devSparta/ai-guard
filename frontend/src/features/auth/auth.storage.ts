import {
  DEMO_SESSION_STORAGE_KEY,
} from './auth.constants'

import type {
  AuthState,
  DemoSession,
} from './auth.types'

export function readAuthState(): AuthState {
  try {
    const raw = sessionStorage.getItem(
      DEMO_SESSION_STORAGE_KEY,
    )

    if (!raw) {
      return { status: 'unauthenticated' }
    }

    const session = JSON.parse(raw) as Partial<DemoSession>

    if (
      session.mode !== 'demo' ||
      typeof session.startedAt !== 'string' ||
      !Number.isFinite(Date.parse(session.startedAt))
    ) {
      return { status: 'unauthenticated' }
    }

    return {
      status: 'authenticated',
      session: {
        mode: 'demo',
        startedAt: session.startedAt,
      },
    }
  } catch {
    return { status: 'unauthenticated' }
  }
}

export function saveDemoSession(
  session: DemoSession,
): void {
  try {
    sessionStorage.setItem(
      DEMO_SESSION_STORAGE_KEY,
      JSON.stringify(session),
    )
  } catch {
    // Продолжаем работу без сохранения сессии.
  }
}

export function clearDemoSession(): void {
  try {
    sessionStorage.removeItem(
      DEMO_SESSION_STORAGE_KEY,
    )
  } catch {
    // Хранилище браузера может быть недоступно.
  }
}
