import {
  useState,
  useRef,
} from 'react'

import type {
  FormEvent,
} from 'react'

import {
  AlertCircle,
  ArrowRight,
  Building2,
  Eye,
  EyeOff,
  LoaderCircle,
  LockKeyhole,
  Mail,
} from 'lucide-react'

import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'

import {
  DEFAULT_ORGANIZATION,
  AUTH_MOCK_DELAY_MS,
  AUTH_BACKEND_UNAVAILABLE_MESSAGE,
} from '../auth.constants'

import {
  validateLoginForm,
  hasLoginFormErrors,
} from '../auth.validation'

import type {
  LoginRequest,
  LoginFormErrors,
} from '../auth.types'

export function LoginForm() {
  const [values, setValues] =
    useState<LoginRequest>({
      email: '',
      password: '',
      organization: DEFAULT_ORGANIZATION,
    })

  const [errors, setErrors] =
    useState<LoginFormErrors>({})

  const [showPassword, setShowPassword] =
    useState(false)

  const [isLoading, setIsLoading] =
    useState(false)

  const [submitError, setSubmitError] =
    useState<string | null>(null)

  const submitting = useRef(false)

  function updateField(
    field: keyof LoginRequest,
    value: string,
  ) {
    setValues((previous) => ({
      ...previous,
      [field]: value,
    }))

    setErrors((previous) => ({
      ...previous,
      [field]: undefined,
    }))

    setSubmitError(null)
  }

  async function handleSubmit(
    event: FormEvent<HTMLFormElement>,
  ) {
    event.preventDefault()

    if (submitting.current) {
      return
    }

    setSubmitError(null)

    const validationErrors =
      validateLoginForm(values)

    setErrors(validationErrors)

    if (
      hasLoginFormErrors(validationErrors)
    ) {
      return
    }

    submitting.current = true
    setIsLoading(true)

    try {
      // Имитация ожидания ответа сервера.
      // Реальный HTTP-запрос не выполняется.
      await new Promise<void>((resolve) => {
        window.setTimeout(
          resolve,
          AUTH_MOCK_DELAY_MS,
        )
      })

      setSubmitError(
        AUTH_BACKEND_UNAVAILABLE_MESSAGE,
      )
    } finally {
      setValues((previous) => ({
        ...previous,
        password: '',
      }))

      setShowPassword(false)
      setIsLoading(false)
      submitting.current = false
    }
  }

  return (
    <form
      noValidate
      onSubmit={handleSubmit}
      className="space-y-3"
      aria-busy={isLoading}
    >
      <div className="space-y-1.5">
        <Label htmlFor="login-email">
          Электронная почта
        </Label>

        <div className="relative">
          <Mail className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />

          <Input
            id="login-email"
            name="email"
            type="email"
            autoComplete="username"
            placeholder="name@company.com"
            value={values.email}
            disabled={isLoading}
            required
            aria-invalid={!!errors.email}
            aria-describedby={
              errors.email
                ? 'login-email-error'
                : undefined
            }
            onChange={(event) =>
              updateField(
                'email',
                event.target.value,
              )
            }
            className="h-10 pl-10"
          />
        </div>

        {errors.email && (
          <p
            id="login-email-error"
            role="alert"
            className="text-xs text-destructive"
          >
            {errors.email}
          </p>
        )}
      </div>

      <div className="space-y-2">
        <Label htmlFor="login-password">
          Пароль
        </Label>

        <div className="relative">
          <LockKeyhole className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />

          <Input
            id="login-password"
            name="password"
            type={
              showPassword
                ? 'text'
                : 'password'
            }
            autoComplete="current-password"
            placeholder="Введите пароль"
            value={values.password}
            disabled={isLoading}
            required
            aria-invalid={!!errors.password}
            aria-describedby={
              errors.password
                ? 'login-password-error'
                : undefined
            }
            onChange={(event) =>
              updateField(
                'password',
                event.target.value,
              )
            }
            className="h-10 pl-10 pr-11"
          />

          <button
            type="button"
            disabled={isLoading}
            aria-label={
              showPassword
                ? 'Скрыть пароль'
                : 'Показать пароль'
            }
            aria-pressed={showPassword}
            onClick={() =>
              setShowPassword(
                (previous) => !previous,
              )
            }
            className="absolute right-2 top-1/2 flex size-8 -translate-y-1/2 items-center justify-center rounded-md text-muted-foreground transition-colors hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/50 disabled:opacity-50"
          >
            {showPassword ? (
              <EyeOff className="size-4" />
            ) : (
              <Eye className="size-4" />
            )}
          </button>
        </div>

        {errors.password && (
          <p
            id="login-password-error"
            role="alert"
            className="text-xs text-destructive"
          >
            {errors.password}
          </p>
        )}
      </div>

      <div className="space-y-2">
        <Label htmlFor="login-organization">
          Организация
        </Label>

        <div className="relative">
          <Building2 className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />

          <Input
            id="login-organization"
            name="organization"
            placeholder="default"
            value={values.organization}
            disabled={isLoading}
            required
            aria-invalid={!!errors.organization}
            aria-describedby={
              errors.organization
                ? 'login-organization-error'
                : undefined
            }
            onChange={(event) =>
              updateField(
                'organization',
                event.target.value,
              )
            }
            className="h-11 pl-10"
          />
        </div>

        {errors.organization && (
          <p
            id="login-organization-error"
            role="alert"
            className="text-xs text-destructive"
          >
            {errors.organization}
          </p>
        )}
      </div>

      {submitError && (
        <div
          role="alert"
          className="flex items-start gap-3 rounded-lg border border-destructive/20 bg-destructive/5 p-3"
        >
          <AlertCircle className="mt-0.5 size-4 shrink-0 text-destructive" />

          <p className="text-xs leading-relaxed text-destructive">
            {submitError}
          </p>
        </div>
      )}

      <Button
        type="submit"
        disabled={isLoading}
        className="h-10 w-full gap-2"
      >
        {isLoading ? (
          <>
            <LoaderCircle className="size-4 animate-spin" />
            Выполняется вход...
          </>
        ) : (
          <>
            Войти в систему
            <ArrowRight className="size-4" />
          </>
        )}
      </Button>
    </form>
  )
}
