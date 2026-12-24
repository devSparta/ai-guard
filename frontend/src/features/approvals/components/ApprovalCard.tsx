import {
  Check,
  ClipboardCheck,
  Clock,
  Eye,
  Lock,
  X,
} from 'lucide-react'

import { Button } from '@/components/ui/button'
import { DecisionBadge } from '@/components/security/DecisionBadge'

import {
  APPROVAL_KIND_LABELS,
  APPROVAL_KIND_DESCRIPTIONS,
  APPROVAL_EXPIRY_WARNING_MS,
} from '../approvals.constants'

import {
  getApprovalRemainingMs,
  formatApprovalRemainingTime,
  isApprovalExpired,
} from '../approvals.utils'

import type {
  Approval,
  ApprovalDecisionValue,
} from '../approvals.types'

interface ApprovalCardProps {
  approval: Approval
  now: number
  isOwner: boolean
  canDecide: boolean
  onDecision?: (
    approval: Approval,
    decision: ApprovalDecisionValue,
  ) => void
}

export function ApprovalCard({
  approval,
  now,
  isOwner,
  canDecide,
  onDecision,
}: ApprovalCardProps) {
  const remainingMs = getApprovalRemainingMs(
    approval,
    now,
  )

  const expired = isApprovalExpired(
    approval,
    now,
  )

  const expiresSoon =
    !expired &&
    remainingMs <= APPROVAL_EXPIRY_WARNING_MS

  const isConfirmation =
    approval.kind === 'REQUIRE_CONFIRMATION'

  const Icon = isConfirmation
    ? ClipboardCheck
    : Eye

  const kindColor = isConfirmation
    ? '#fbbf24'
    : '#fb923c'

  const timeColor = expired
    ? '#f87171'
    : expiresSoon
      ? '#fbbf24'
      : '#94a3b8'

  const actionsDisabled =
    expired || !canDecide || !onDecision

  const expiresAt = new Date(
    approval.expires_at,
  )

  const formattedExpiry = Number.isFinite(
    expiresAt.getTime(),
  )
    ? expiresAt.toLocaleString('ru-RU')
    : 'Некорректная дата'

  return (
    <article className="flex min-w-0 flex-col gap-5 rounded-xl border border-border bg-card p-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex min-w-0 items-center gap-3">
          <div
            className="flex size-11 shrink-0 items-center justify-center rounded-lg"
            style={{
              color: kindColor,
              backgroundColor: `${kindColor}15`,
            }}
          >
            <Icon className="size-6" />
          </div>

          <div className="min-w-0">
            <h2 className="text-sm font-semibold">
              {APPROVAL_KIND_LABELS[approval.kind]}
            </h2>

            <p className="mt-1 text-xs text-muted-foreground">
              {isOwner
                ? 'Ваш запрос'
                : 'Запрос другого пользователя'}
            </p>
          </div>
        </div>

        <DecisionBadge
          decision={approval.kind}
        />
      </div>

      <p className="text-sm leading-relaxed text-muted-foreground">
        {APPROVAL_KIND_DESCRIPTIONS[approval.kind]}
      </p>

      <div className="space-y-2 border-t border-border pt-4">
        <p className="text-xs font-medium text-muted-foreground">
          Коды причин
        </p>

        <div className="flex flex-wrap gap-2">
          {approval.reason_codes.length > 0
            ? approval.reason_codes.map(
                (reason, index) => (
                  <span
                    key={`${reason}-${index}`}
                    className="max-w-full break-all rounded-md border border-border bg-muted/50 px-2.5 py-1 font-mono text-xs"
                  >
                    {reason}
                  </span>
                ),
              )
            : (
                <span className="text-xs text-muted-foreground">
                  Коды причин отсутствуют
                </span>
              )}
        </div>
      </div>

      <div className="grid gap-3 sm:grid-cols-2">
        <div className="min-w-0 space-y-1">
          <p className="text-xs text-muted-foreground">
            ID согласования
          </p>

          <p className="break-all font-mono text-xs">
            {approval.id}
          </p>
        </div>

        <div className="min-w-0 space-y-1">
          <p className="text-xs text-muted-foreground">
            ID запроса
          </p>

          <p className="break-all font-mono text-xs">
            {approval.request_id}
          </p>
        </div>
      </div>

      <div
        className="space-y-2 rounded-lg border p-3"
        style={{
          borderColor: `${timeColor}30`,
          backgroundColor: `${timeColor}08`,
        }}
      >
        <div
          className="flex flex-wrap items-center justify-between gap-2"
          style={{ color: timeColor }}
        >
          <div className="flex items-center gap-2">
            <Clock className="size-4 shrink-0" />

            <span className="text-xs font-medium">
              {expired
                ? 'Согласование просрочено'
                : 'До истечения срока'}
            </span>
          </div>

          <span className="text-lg font-semibold tabular-nums">
            {formatApprovalRemainingTime(
              remainingMs,
            )}
          </span>
        </div>

        <p className="text-xs text-muted-foreground">
          Действует до: {formattedExpiry}
        </p>
      </div>

      {!canDecide && !expired && (
        <div className="flex items-start gap-2 text-xs leading-relaxed text-muted-foreground">
          <Lock className="mt-0.5 size-4 shrink-0" />

          <p>
            {isConfirmation
              ? 'Подтверждение доступно только автору запроса.'
              : isOwner
                ? 'Нельзя рассматривать собственный запрос.'
                : 'Рассмотрение доступно аналитику или администратору другой учётной записи.'}
          </p>
        </div>
      )}

      <div className="mt-auto flex flex-wrap justify-end gap-2 border-t border-border pt-4">
        <Button
          type="button"
          variant="outline"
          disabled={actionsDisabled}
          className="border-destructive/30 text-destructive hover:bg-destructive/10 hover:text-destructive"
          onClick={() =>
            onDecision?.(approval, 'REJECTED')
          }
        >
          <X className="size-4" />
          Отклонить
        </Button>

        <Button
          type="button"
          disabled={actionsDisabled}
          onClick={() =>
            onDecision?.(approval, 'APPROVED')
          }
        >
          <Check className="size-4" />

          {isConfirmation
            ? 'Подтвердить'
            : 'Одобрить'}
        </Button>
      </div>
    </article>
  )
}
