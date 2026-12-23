import { useAuth } from '@/features/auth/useAuth'
import {
  ClipboardCheck,
  Eye,
  Clock,
  ArrowUpRight,
} from 'lucide-react'

import { Link } from 'react-router-dom'

import type {
  ChatPendingApproval as PendingApproval,
} from '../chat.types'

interface ChatPendingApprovalProps {
  approval: PendingApproval
}

function formatExpiration(value: string): string {
  const date = new Date(value)

  if (Number.isNaN(date.getTime())) {
    return 'Не указано'
  }

  return new Intl.DateTimeFormat('ru-RU', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  }).format(date)
}

export function ChatPendingApproval({
  approval,
}: ChatPendingApprovalProps) {
  const { isDemo } = useAuth()
  const isConfirmation =
    approval.kind === 'REQUIRE_CONFIRMATION'

  const Icon = isConfirmation
    ? ClipboardCheck
    : Eye

  const color = isConfirmation
    ? '#fbbf24'
    : '#fb923c'

  return (
    <section
      aria-label="Ожидающее согласование"
      className="min-w-0 space-y-3 rounded-xl border p-4"
      style={{
        borderColor: `${color}35`,
        backgroundColor: `${color}08`,
      }}
    >

      <div className="flex items-center gap-2">
        <Icon
          className="size-4 shrink-0"
          style={{ color }}
        />

        <h3
          className="text-sm font-medium"
          style={{ color }}
        >
          {isConfirmation
            ? 'Ожидается подтверждение'
            : 'Ожидается рассмотрение'}
        </h3>
      </div>

      <p className="text-xs leading-relaxed text-muted-foreground">
        {isConfirmation
          ? 'Для продолжения обработки запроса необходимо подтверждение его автора.'
          : 'Для продолжения обработки запроса необходимо решение уполномоченного сотрудника.'}
      </p>

      <div className="space-y-3 rounded-lg border border-border bg-card/50 p-3">

        <div className="space-y-1">
          <p className="text-[11px] text-muted-foreground">
            Идентификатор согласования
          </p>

          <p className="wrap-break-word font-mono text-xs">
            {approval.id}
          </p>
        </div>

        <div className="flex items-start gap-2">
          <Clock className="mt-0.5 size-3.5 shrink-0 text-muted-foreground" />

          <div className="space-y-1">
            <p className="text-[11px] text-muted-foreground">
              Действительно до
            </p>

            <p className="text-xs font-medium">
              {formatExpiration(
                approval.expires_at,
              )}
            </p>
          </div>
        </div>

      </div>

      {isDemo && <Link
        to="/approvals"
        className="inline-flex items-center gap-2 rounded-sm text-xs font-medium text-primary hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
      >
        Открыть раздел согласований

        <ArrowUpRight className="size-3.5" />
      </Link>}

      <p className="text-[11px] leading-relaxed text-muted-foreground">
        {isDemo ? 'Демонстрационная заявка.' : 'Возобновление через интерфейс пока недоступно.'}
      </p>

    </section>
  )
}
