import {
  Info,
  ShieldCheck,
} from 'lucide-react'

import { Navigate } from 'react-router-dom'

import { LoginBrand } from '@/features/auth/components/LoginBrand'
import { LoginForm } from '@/features/auth/components/LoginForm'
import { DemoLogin } from '@/features/auth/components/DemoLogin'

import {
  DEFAULT_AUTHENTICATED_ROUTE,
} from '@/features/auth/auth.constants'

import { useAuth } from '@/features/auth/useAuth'

export function LoginPage() {
  const { isAuthenticated, notice } = useAuth()

  if (isAuthenticated) {
    return (
      <Navigate
        to={DEFAULT_AUTHENTICATED_ROUTE}
        replace
      />
    )
  }

  return (
    <main className="flex min-h-dvh items-center justify-center bg-background px-4 py-4 text-foreground sm:px-6">
      <div className="w-full max-w-[1120px]">
        <div className="grid items-center gap-8 lg:grid-cols-[1fr_480px] xl:gap-12">
          <div className="hidden min-w-0 lg:block">
            <LoginBrand />
          </div>

          <section className="mx-auto w-full max-w-[480px]">
            <div className="mb-5 flex items-center justify-center gap-3 lg:hidden">
              <div className="flex size-10 items-center justify-center rounded-xl border border-primary/20 bg-primary/10">
                <ShieldCheck className="size-6 text-primary" />
              </div>

              <div>
                <p className="text-xl font-semibold">
                  AI Guard
                </p>

                <p className="text-xs text-muted-foreground">
                  Платформа защиты AI
                </p>
              </div>
            </div>

            <div className="space-y-3 rounded-xl border bg-card p-4 shadow-xl sm:p-5">
              <div>
                <h1 className="text-2xl font-semibold tracking-tight">
                  Вход в систему
                </h1>
              </div>

              <div className="flex items-start gap-2 rounded-lg border border-amber-500/20 bg-amber-500/5 p-2.5">
                <Info className="mt-0.5 size-4 shrink-0 text-amber-400" />

                <div>
                  <p className="text-xs font-medium text-amber-400">
                    Вход через API
                  </p>

                  <p className="mt-1 text-xs leading-relaxed text-muted-foreground">
                    Для входа нужен сервер AI Guard. Без сервера доступен отдельный демо-режим.
                  </p>
                </div>
              </div>

              {notice && <p role="alert" className="text-sm text-warning">{notice}</p>}
              <LoginForm />

              <div className="flex items-center gap-3">
                <div className="h-px flex-1 bg-border" />

                <span className="text-xs text-muted-foreground">
                  или
                </span>

                <div className="h-px flex-1 bg-border" />
              </div>

              <DemoLogin />
            </div>
          </section>
        </div>

        <footer className="mt-3 text-center text-[11px] text-muted-foreground">
          AI Guard · Платформа безопасности корпоративного AI
        </footer>
      </div>
    </main>
  )
}
