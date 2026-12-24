import { Navigate, Outlet } from 'react-router-dom'

import { useDemoProfile } from './useDemoProfile'

export function RequireSecurityAccess() {
  const { canViewSecurity } = useDemoProfile()

  if (!canViewSecurity) {
    return <Navigate to="/chat" replace />
  }

  return <Outlet />
}