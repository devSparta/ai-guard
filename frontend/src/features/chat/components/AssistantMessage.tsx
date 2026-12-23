import {
  ShieldCheck,
  ShieldX,
  ClipboardCheck,
  Eye,
  Info,
  AlertTriangle,
} from 'lucide-react'

import {
  ChatSecurityCard,
} from './ChatSecurityCard'

import type {
  SendMessageResponse,
} from '../chat.types'

interface AssistantMessageProps {
  response: SendMessageResponse
}

export function AssistantMessage({
  response,
}: AssistantMessageProps) {
  const {
    message,
    security,
  } = response

  const isFixtureOnly =
    security.reason_codes.includes(
      'FIXTURE_ONLY',
    )

  const canDisplayMessage =
    !isFixtureOnly &&
    (
      security.decision === 'ALLOW' ||
      security.decision === 'ALLOW_WITH_MASKING'
    )

  const isBlocked =
    security.decision === 'BLOCK'

  const AvatarIcon =
    isBlocked ? ShieldX : ShieldCheck

  function renderResult() {
    if (isFixtureOnly) {
      return (
        <div className="space-y-2 rounded-xl border border-warning/25 bg-warning/5 p-4">
          <div className="flex items-center gap-2 text-sm font-medium text-warning">
            <Info className="size-4 shrink-0" />

            Запрос недоступен в демо-режиме
          </div>

          <p className="text-sm leading-relaxed text-muted-foreground">
            Выберите готовый демонстрационный
            сценарий. Реальная обработка запроса
            без Backend невозможна.
          </p>
        </div>
      )
    }

    switch (security.decision) {
      case 'ALLOW':
      case 'ALLOW_WITH_MASKING':
        return (
          <div className="space-y-3 rounded-xl border border-border bg-card p-4">

            {security.decision ===
              'ALLOW_WITH_MASKING' && (
              <div className="flex items-start gap-2 rounded-lg border border-blue-400/20 bg-blue-400/5 p-3 text-xs text-blue-400">
                <Info className="size-4 shrink-0" />

                <span>
                  Получено решение о маскировании
                  данных.
                </span>
              </div>
            )}

            {canDisplayMessage && message ? (
              <p className="whitespace-pre-wrap wrap-break-word text-sm leading-relaxed">
                {message.content}
              </p>
            ) : (
              <p className="text-sm text-muted-foreground">
                Запрос обработан, но текст
                ответа отсутствует.
              </p>
            )}

          </div>
        )

      case 'BLOCK':
        return (
          <div className="space-y-2 rounded-xl border border-red-400/25 bg-red-400/5 p-4">
            <div className="flex items-center gap-2 text-sm font-medium text-red-400">
              <ShieldX className="size-4 shrink-0" />

              Запрос заблокирован
            </div>

            <p className="text-sm leading-relaxed text-muted-foreground">
              AI Guard заблокировал обработку
              запроса. Ответ AI не отображается.
            </p>
          </div>
        )

      case 'REQUIRE_CONFIRMATION':
        return (
          <div className="space-y-2 rounded-xl border border-warning/25 bg-warning/5 p-4">
            <div className="flex items-center gap-2 text-sm font-medium text-warning">
              <ClipboardCheck className="size-4 shrink-0" />

              Требуется подтверждение
            </div>

            <p className="text-sm leading-relaxed text-muted-foreground">
              Для продолжения обработки запроса
              необходимо подтверждение пользователя.
            </p>
          </div>
        )

      case 'REVIEW':
        return (
          <div className="space-y-2 rounded-xl border border-orange-400/25 bg-orange-400/5 p-4">
            <div className="flex items-center gap-2 text-sm font-medium text-orange-400">
              <Eye className="size-4 shrink-0" />

              Требуется рассмотрение
            </div>

            <p className="text-sm leading-relaxed text-muted-foreground">
              Запрос ожидает рассмотрения
              уполномоченным сотрудником.
            </p>
          </div>
        )

      default:
        return (
          <div className="space-y-2 rounded-xl border border-warning/25 bg-warning/5 p-4">
            <div className="flex items-center gap-2 text-sm font-medium text-warning">
              <AlertTriangle className="size-4 shrink-0" />

              Неизвестное решение безопасности
            </div>

            <p className="text-sm leading-relaxed text-muted-foreground">
              Ответ AI скрыт, поскольку полученное
              решение безопасности не поддерживается
              текущей версией интерфейса.
            </p>
          </div>
        )
    }
  }

  return (
    <div className="flex min-w-0 items-start gap-3">

      <div
        className={[
          'flex size-9 shrink-0 items-center',
          'justify-center rounded-xl',
          isBlocked
            ? 'bg-red-400/10 text-red-400'
            : 'bg-primary/10 text-primary',
        ].join(' ')}
      >
        <AvatarIcon className="size-5" />
      </div>

      <div className="min-w-0 flex-1 space-y-2">

        <div className="flex flex-wrap items-center gap-2 text-[11px] text-muted-foreground">
          <span>AI Guard</span>

          <span>·</span>

          <span>Демо-ответ</span>
        </div>

        {renderResult()}

        <ChatSecurityCard
          security={security}
        />

      </div>

    </div>
  )
}
