import {
  Clock,
  ShieldCheck,
  ShieldX,
} from 'lucide-react'

import { Button } from '@/components/ui/button'
import { DecisionBadge } from '@/components/security/DecisionBadge'

import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'

import {
  getApprovalRemainingMs,
  formatApprovalRemainingTime,
  isApprovalExpired,
} from '../approvals.utils'

import type {
  Approval,
  ApprovalDecisionValue,
} from '../approvals.types'

interface ApprovalDecisionDialogProps {
  detail?: import('../approvals.api').Details
  approval: Approval
  decision: ApprovalDecisionValue
  now: number
  canDecide: boolean
  onClose: () => void
  onConfirm: () => void
}

export function ApprovalDecisionDialog({
  approval, detail,
  decision,
  now,
  canDecide,
  onClose,
  onConfirm,
}: ApprovalDecisionDialogProps) {
  const isApproved = decision === 'APPROVED'

  const isConfirmation =
    approval.kind === 'REQUIRE_CONFIRMATION'

  const expired = isApprovalExpired(
    approval,
    now,
  )

  const remainingMs = getApprovalRemainingMs(
    approval,
    now,
  )

  const actionLabel = isApproved
    ? isConfirmation
      ? 'Подтвердить'
      : 'Одобрить'
    : 'Отклонить'

  const Icon = isApproved
    ? ShieldCheck
    : ShieldX

  const actionColor = isApproved
    ? '#2dd4bf'
    : '#f87171'

  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open) {
          onClose()
        }
      }}
    >
      <DialogContent className="sm:max-w-[520px]">
        <DialogHeader>
          <div className="mb-2 flex items-center gap-3">
            <div
              className="flex size-11 shrink-0 items-center justify-center rounded-lg"
              style={{
                color: actionColor,
                backgroundColor: `${actionColor}15`,
              }}
            >
              <Icon className="size-6" />
            </div>

            <DialogTitle>
              {actionLabel} согласование?
            </DialogTitle>
          </div>

          <DialogDescription>
            Проверьте информацию перед
            принятием решения.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4">
          <div className="space-y-4 rounded-lg border border-border bg-muted/20 p-4">
            <div className="space-y-2">
              <p className="text-xs text-muted-foreground">
                Тип согласования
              </p>

              <DecisionBadge
                decision={approval.kind}
              />
            </div>

            <div className="space-y-1">
              <p className="text-xs text-muted-foreground">
                ID согласования
              </p>

              <p className="break-all font-mono text-xs">
                {approval.id}
              </p>
            </div>

            <div className="space-y-2">
              <p className="text-xs text-muted-foreground">
                Коды причин
              </p>

              <div className="flex flex-wrap gap-2">
                {approval.reason_codes.length > 0
                  ? approval.reason_codes.map(
                      (reason, index) => (
                        <span
                          key={`${reason}-${index}`}
                          className="max-w-full break-all rounded-md border border-border bg-muted px-2 py-1 font-mono text-xs"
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

            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border pt-3">
              <div className="flex items-center gap-2 text-xs text-muted-foreground">
                <Clock className="size-4" />
                Оставшееся время
              </div>

              <span
                className={`text-sm font-semibold tabular-nums ${
                  expired
                    ? 'text-red-400'
                    : 'text-foreground'
                }`}
              >
                {formatApprovalRemainingTime(
                  remainingMs,
                )}
              </span>
            </div>
          </div>

          <p className="text-sm leading-relaxed text-muted-foreground">
            {isApproved
              ? 'Одобрение позволяет продолжить серверную обработку запроса, но не гарантирует решение ALLOW.'
              : 'Запрос на согласование будет отклонён.'}
          </p>

          {detail ? <div className="space-y-2 rounded-lg border p-3 text-sm wrap-anywhere">
            <p>Действие · {detail.tool_name || detail.kind}</p>
            {detail.preview && <>
              <p>Получатель · {detail.preview.to}</p>
              <p>Тема · {detail.preview.subject}</p>
            </>}
            <p>Риск · {detail.risk_score ?? 'нет оценки'}</p>
          </div> : <div className="rounded-lg border border-amber-500/20 bg-amber-500/5 p-3 text-xs leading-relaxed text-amber-400">
            Демонстрационный режим.
            Решение не отправляется на сервер.
          </div>}

          {expired && (
            <p
              role="alert"
              className="text-sm text-red-400"
            >
              Срок действия согласования истёк.
              Операция недоступна.
            </p>
          )}

          {!canDecide && !expired && (
            <p
              role="alert"
              className="text-sm text-red-400"
            >
              У текущего пользователя нет права
              принять решение.
            </p>
          )}
        </div>

        <DialogFooter>
          <Button
            type="button"
            variant="outline"
            onClick={onClose}
          >
            Отмена
          </Button>

          <Button
            type="button"
            variant={
              isApproved
                ? 'default'
                : 'destructive'
            }
            disabled={expired || !canDecide}
            onClick={onConfirm}
          >
            {actionLabel}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
