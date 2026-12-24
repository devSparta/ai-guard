import {
  Navigate,
  Outlet,
} from 'react-router-dom'

import {
  LOGIN_ROUTE,
} from './auth.constants'

import {
  useAuth,
} from './useAuth'

export function RequireAuth() {
  const { isAuthenticated } = useAuth()

  if (!isAuthenticated) {
    return (
      <Navigate
        to={LOGIN_ROUTE}
        replace
      />
    )
  }

  return <Outlet />
}
