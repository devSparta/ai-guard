import { useAuth } from './useAuth'
import { useEffect, useState } from 'react'
import type { ReactNode } from 'react'

import {
  DemoProfileContext,
} from './demo-profile.context'

import type {
  UserRole,
} from './demo-profile.context'

const DEMO_ROLE_STORAGE_KEY = 'ai-guard:demo-role'

function getInitialRole(): UserRole {
  try {
    const savedRole = sessionStorage.getItem(
      DEMO_ROLE_STORAGE_KEY,
    )

    if (
      savedRole === 'USER' ||
      savedRole === 'SECURITY_ANALYST' ||
      savedRole === 'ADMIN'
    ) {
      return savedRole
    }
  } catch {
    // Хранилище браузера может быть недоступно.
  }

  return 'SECURITY_ANALYST'
}

interface DemoProfileProviderProps {
  children: ReactNode
}

export function DemoProfileProvider({
  children,
}: DemoProfileProviderProps) {
  const { user } = useAuth()
  const [demoRole, setDemoRole] =
    useState<UserRole>(getInitialRole)

  useEffect(() => {
    try {
      sessionStorage.setItem(
        DEMO_ROLE_STORAGE_KEY,
        demoRole,
      )
    } catch {
      // Продолжаем работу без сохранения роли.
    }
  }, [demoRole])

  const role = !user ? demoRole : user.roles.includes('ADMIN') ? 'ADMIN'
    : user.roles.includes('SECURITY_ANALYST') ? 'SECURITY_ANALYST' : 'USER'
  function setRole(next: UserRole) {
    if (!user) setDemoRole(next)
  }

  const canViewSecurity =
    role === 'SECURITY_ANALYST' ||
    role === 'ADMIN'

  const canManagePolicies = role === 'ADMIN'

  return (
    <DemoProfileContext.Provider
      value={{
        role,
        setRole,
        canViewSecurity,
        canManagePolicies,
      }}
    >
      {children}
    </DemoProfileContext.Provider>
  )
}