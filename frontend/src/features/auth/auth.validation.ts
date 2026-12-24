import type {
  LoginRequest,
  LoginFormErrors,
} from './auth.types'

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

export function validateLoginForm(
  values: LoginRequest,
): LoginFormErrors {
  const errors: LoginFormErrors = {}

  const email = values.email.trim()

  if (!email) {
    errors.email =
      'Введите электронную почту.'
  } else if (!EMAIL_PATTERN.test(email)) {
    errors.email =
      'Введите корректный адрес электронной почты.'
  }

  if (!values.password) {
    errors.password =
      'Введите пароль.'
  }

  if (!values.organization.trim()) {
    errors.organization =
      'Укажите организацию.'
  }

  return errors
}

export function hasLoginFormErrors(
  errors: LoginFormErrors,
): boolean {
  return Object.keys(errors).length > 0
}
