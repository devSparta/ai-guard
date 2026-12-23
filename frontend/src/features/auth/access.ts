import type { AuthRole } from './auth.types.ts'

export function canReview(role: AuthRole): boolean {
  return role === 'ADMIN' || role === 'SECURITY_ANALYST'
}

export function accessFor(roles: readonly AuthRole[]) {
  const canManagePolicies = roles.includes('ADMIN')
  const canViewSecurity = roles.some(canReview)
  const role: AuthRole = canManagePolicies ? 'ADMIN'
    : canViewSecurity ? 'SECURITY_ANALYST' : 'USER'
  return { role, canManagePolicies, canViewSecurity }
}
