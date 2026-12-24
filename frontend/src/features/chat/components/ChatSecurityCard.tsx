import { useAuth } from '@/features/auth/useAuth'
import {
  ShieldCheck,
  Info,
  AlertTriangle,
} from 'lucide-react'

import {
  DecisionBadge,
} from '@/components/security/DecisionBadge'

import {
  SeverityBadge,
} from '@/components/security/SeverityBadge'

import type {
  ChatSecuritySummary,
  ChatSeverity,
} from '../chat.types'

interface ChatSecurityCardProps {
  security: ChatSecuritySummary
}

const severityColors: Record<ChatSeverity, string> = {
  LOW: '#4ade80',
  MEDIUM: '#fbbf24',
  HIGH: '#fb923c',
  CRITICAL: '#fb7185',
}

export function ChatSecurityCard({
  security,
}: ChatSecurityCardProps) {
  const { isDemo } = useAuth()
  const isFixtureOnly =
    security.reason_codes.includes(
      'FIXTURE_ONLY',
    )

  const isValidRisk =
    Number.isFinite(security.risk_score) &&
    Number.isInteger(security.risk_score) &&
    security.risk_score >= 0 &&
    security.risk_score <= 100

  const riskColor =
    severityColors[security.severity] ??
    '#94a3b8'

  return (
    <section
      aria-label="Результат проверки безопасности"
      className="min-w-0 space-y-4 rounded-xl border border-border bg-card p-4"
    >

      {/* Заголовок */}

      <div className="flex flex-wrap items-center justify-between gap-2">

        <div className="flex items-center gap-2">
          <ShieldCheck className="size-4 shrink-0 text-primary" />

          <h3 className="text-sm font-medium">
            Проверка безопасности
          </h3>
        </div>

        <span className="rounded-md border border-border px-2 py-1 text-[10px] text-muted-foreground">
          {isDemo ? 'Демо-результат' : 'Результат API'}
        </span>

      </div>

      {/* Решение и уровень угрозы */}

      <div className="flex flex-wrap items-center gap-2">
        <DecisionBadge
          decision={security.decision}
        />

        {!isFixtureOnly && (
          <SeverityBadge
            severity={security.severity}
          />
        )}
      </div>

      {/* Уровень риска */}

      {isFixtureOnly ? (
        <div className="flex items-start gap-2 rounded-lg border border-warning/20 bg-warning/5 p-3">
          <Info className="mt-0.5 size-4 shrink-0 text-warning" />

          <div className="space-y-1">
            <p className="text-xs font-medium text-warning">
              Оценка риска недоступна
            </p>

            <p className="text-xs leading-relaxed text-muted-foreground">
              Для этого запроса отсутствует
              демонстрационный сценарий.
              Реальная проверка не выполнялась.
            </p>
          </div>
        </div>
      ) : isValidRisk ? (
        <div className="space-y-2">

          <div className="flex items-center justify-between gap-3">
            <span className="text-xs text-muted-foreground">
              Уровень риска
            </span>

            <span
              className="text-lg font-semibold tabular-nums"
              style={{ color: riskColor }}
            >
              {security.risk_score}

              <span className="ml-1 text-xs font-normal text-muted-foreground">
                / 100
              </span>
            </span>
          </div>

          <div
            role="meter"
            aria-label="Уровень риска"
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={security.risk_score}
            className="h-2 overflow-hidden rounded-full bg-secondary"
          >
            <div
              className="h-full rounded-full transition-all"
              style={{
                width: `${security.risk_score}%`,
                backgroundColor: riskColor,
              }}
            />
          </div>

        </div>
      ) : (
        <div className="flex items-center gap-2 text-xs text-warning">
          <AlertTriangle className="size-4 shrink-0" />

          Некорректное значение уровня риска.
        </div>
      )}

      {/* Коды причин */}

      <div className="space-y-2 border-t border-border pt-3">

        <p className="text-xs font-medium text-muted-foreground">
          Коды причин
        </p>

        {security.reason_codes.length === 0 ? (
          <p className="text-xs text-muted-foreground">
            Коды причин отсутствуют
          </p>
        ) : (
          <div className="flex flex-wrap gap-2">
            {security.reason_codes.map(
              (reason, index) => (
                <span
                  key={`${reason}-${index}`}
                  className="max-w-full rounded-md border border-border bg-secondary/50 px-2 py-1 font-mono text-[11px] wrap-break-word text-foreground"
                >
                  {reason}
                </span>
              ),
            )}
          </div>
        )}

      </div>

    </section>
  )
}
