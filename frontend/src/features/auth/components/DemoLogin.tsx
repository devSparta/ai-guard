import { useState } from 'react'

import {
  ArrowRight,
  CheckCircle2,
  FlaskConical,
  Shield,
  ShieldCheck,
  UserRound,
} from 'lucide-react'

import { Button } from '@/components/ui/button'
import { cn } from '@/lib/utils'

import { useAuth } from '../useAuth'
import { useDemoProfile } from '../useDemoProfile'

import type {
  UserRole,
} from '../demo-profile.context'

const DEMO_OPTIONS = [
  {
    role: 'USER',
    title: 'Пользователь',
    description:
      'AI-чат, документы и согласования.',
    icon: UserRound,
  },
  {
    role: 'SECURITY_ANALYST',
    title: 'Аналитик',
    description:
      'Мониторинг угроз и событий безопасности.',
    icon: Shield,
  },
  {
    role: 'ADMIN',
    title: 'Администратор',
    description:
      'Управление политиками безопасности.',
    icon: ShieldCheck,
  },
] as const

export function DemoLogin() {
  const { role, setRole } = useDemoProfile()
  const { loginDemo } = useAuth()

  const [selectedRole, setSelectedRole] =
    useState<UserRole>(role)

  const selectedOption = DEMO_OPTIONS.find(
    (option) => option.role === selectedRole,
  )

  function handleDemoLogin() {
    setRole(selectedRole)
    loginDemo()
  }

  return (
    <section className="space-y-2">
      <div>
        <div className="flex items-center gap-2">
          <FlaskConical className="size-4 text-primary" />

          <h2 className="text-sm font-semibold">
            Демонстрационный вход
          </h2>
        </div>

        <p className="mt-1 text-xs text-muted-foreground">
          Выберите роль для знакомства с системой.
        </p>
      </div>

      <fieldset className="grid grid-cols-3 gap-2">
        <legend className="sr-only">
          Демонстрационная роль
        </legend>

        {DEMO_OPTIONS.map((option) => {
          const Icon = option.icon

          const isSelected =
            selectedRole === option.role

          return (
            <label
              key={option.role}
              className={cn(
                'relative flex min-w-0 cursor-pointer flex-col items-center justify-center gap-1.5 rounded-lg border px-1 py-2 transition-colors',
                'focus-within:ring-2 focus-within:ring-primary/50',
                isSelected
                  ? 'border-primary/60 bg-primary/5'
                  : 'border-border bg-background hover:border-primary/30',
              )}
            >
              <input
                type="radio"
                name="demo-role"
                value={option.role}
                checked={isSelected}
                onChange={() =>
                  setSelectedRole(option.role)
                }
                className="sr-only"
              />

              <Icon className="size-5 text-primary" />

              <span className="text-center text-[10px] font-medium sm:text-xs">
                {option.title}
              </span>

              {isSelected && (
                <CheckCircle2
                    aria-hidden="true"
                    className="absolute right-1.5 top-1.5 size-3 text-primary"
                />
                )}
            </label>
          )
        })}
      </fieldset>

      <p
        aria-live="polite"
        className="flex min-h-6 items-center justify-center text-center text-[11px] leading-relaxed text-muted-foreground"
      >
        {selectedOption?.description}
      </p>

      <Button
        type="button"
        variant="outline"
        onClick={handleDemoLogin}
        className="h-10 w-full gap-2"
      >
        Войти в демо-режим
        <ArrowRight className="size-4" />
      </Button>

      <p className="text-center text-[11px] text-muted-foreground">
        Без подключения к реальному Backend.
      </p>
    </section>
  )
}
