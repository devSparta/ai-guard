import { useAuth } from '@/features/auth/useAuth'
import { useState } from 'react'

import {
  Info,
  ShieldCheck,
  CheckCircle2,
  AlertCircle,
  X,
} from 'lucide-react'

import { Button } from '@/components/ui/button'

import { useDemoProfile } from '@/features/auth/useDemoProfile'
import { DEMO_USER_IDS } from '@/features/auth/demo-users'

import {
  ApprovalStatsCards,
} from '@/features/approvals/components/ApprovalStatsCards'

import {
  ApprovalFiltersBar,
} from '@/features/approvals/components/ApprovalFiltersBar'

import {
  ApprovalsList,
} from '@/features/approvals/components/ApprovalsList'

import {
  ApprovalDecisionDialog,
} from '@/features/approvals/components/ApprovalDecisionDialog'

import {
  useApprovalClock,
} from '@/features/approvals/hooks/useApprovalClock'

import {
  DEFAULT_APPROVAL_FILTERS,
} from '@/features/approvals/approvals.constants'

import {
  createMockApprovals,
} from '@/features/approvals/approvals.mock'

import {
  canViewApproval,
  canDecideApproval,
  filterApprovals,
  getApprovalStats,
  isApprovalExpired,
} from '@/features/approvals/approvals.utils'

import type {
  Approval,
  ApprovalFilters,
  ApprovalDecision,
  ApprovalDecisionValue,
} from '@/features/approvals/approvals.types'

interface DecisionDialogState {
  approvalId: string
  decision: ApprovalDecisionValue
  actorId: string
}

interface ApprovalNotice {
  type: 'success' | 'error'
  message: string
}

export function ApprovalsPage() {
  const { user } = useAuth()
  const { role } = useDemoProfile()

  const currentUserId = user?.id ?? DEMO_USER_IDS[role]

  const [approvals, setApprovals] =
    useState<Approval[]>(createMockApprovals)

  const [filters, setFilters] =
    useState<ApprovalFilters>({
      ...DEFAULT_APPROVAL_FILTERS,
    })

  const [dialog, setDialog] =
    useState<DecisionDialogState | null>(null)

  const [notice, setNotice] =
    useState<ApprovalNotice | null>(null)

  const now = useApprovalClock()

  if (dialog && dialog.actorId !== currentUserId) setDialog(null)

  const visibleApprovals = approvals.filter(
    (approval) =>
      canViewApproval(
        approval,
        role,
        currentUserId,
      ),
  )

  const filteredApprovals = filterApprovals(
    visibleApprovals,
    filters,
    now,
  )

  const stats = getApprovalStats(
    visibleApprovals,
    now,
  )

  const selectedApproval =
    dialog && dialog.actorId === currentUserId
      ? visibleApprovals.find(
          (approval) =>
            approval.id === dialog.approvalId,
        )
      : undefined

  function handleDecision(
    approval: Approval,
    decision: ApprovalDecisionValue,
  ) {
    setNotice(null)

    const currentTime = Date.now()

    if (isApprovalExpired(approval, currentTime)) {
      setNotice({
        type: 'error',
        message:
          'Срок действия согласования истёк.',
      })

      return
    }

    if (
      !canDecideApproval(
        approval,
        role,
        currentUserId,
        currentTime,
      )
    ) {
      setNotice({
        type: 'error',
        message:
          'Недостаточно прав для принятия решения.',
      })

      return
    }

    setDialog({
      approvalId: approval.id,
      decision,
      actorId: currentUserId,
    })
  }

  function handleConfirmDecision() {
    if (!dialog) {
      return
    }

    const approval = approvals.find(
      (item) => item.id === dialog.approvalId,
    )

    if (!approval) {
      setDialog(null)

      setNotice({
        type: 'error',
        message:
          'Согласование больше недоступно.',
      })

      return
    }

    const currentTime = Date.now()

    if (isApprovalExpired(approval, currentTime)) {
      setDialog(null)

      setNotice({
        type: 'error',
        message:
          'Срок действия согласования истёк.',
      })

      return
    }

    if (
      dialog.actorId !== currentUserId ||
      !canDecideApproval(
        approval,
        role,
        currentUserId,
        currentTime,
      )
    ) {
      setDialog(null)

      setNotice({
        type: 'error',
        message:
          'Недостаточно прав для принятия решения.',
      })

      return
    }

    const payload: ApprovalDecision = {
      decision: dialog.decision,
    }

    // Демонстрационная обработка.
    // При интеграции здесь будет вызов:
    // POST /approvals/{approval_id}/decision

    setApprovals((current) =>
      current.filter(
        (item) => item.id !== approval.id,
      ),
    )

    const isApproved =
      payload.decision === 'APPROVED'

    const message = isApproved
      ? approval.kind === 'REQUIRE_CONFIRMATION'
        ? 'Демонстрационный запрос подтверждён.'
        : 'Демонстрационное согласование одобрено.'
      : 'Демонстрационное согласование отклонено.'

    setNotice({
      type: 'success',
      message,
    })

    setDialog(null)
  }

  return (
    <div className="space-y-6 p-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-3xl font-semibold tracking-tight">
            Согласования
          </h1>

          <p className="mt-2 text-sm text-muted-foreground">
            Подтверждение и рассмотрение запросов
            корпоративного AI-ассистента.
          </p>
        </div>

        <div className="flex items-center gap-2 rounded-lg border border-border bg-card px-3 py-2 text-xs text-muted-foreground">
          <ShieldCheck className="size-4 text-teal-400" />

          Контроль действий
        </div>
      </div>

      <div className="flex items-start gap-3 rounded-lg border border-amber-500/20 bg-amber-500/5 px-4 py-3 text-sm text-amber-400">
        <Info className="mt-0.5 size-4 shrink-0" />

        <p>
          Отображаются демонстрационные данные.
          Backend не подключён.
          Решения сохраняются только
          в текущем состоянии страницы.
        </p>
      </div>

      {notice && (
        <div
          role={
            notice.type === 'error'
              ? 'alert'
              : 'status'
          }
          className={`flex items-center gap-3 rounded-lg border px-4 py-3 text-sm ${
            notice.type === 'success'
              ? 'border-emerald-500/20 bg-emerald-500/5 text-emerald-400'
              : 'border-red-500/20 bg-red-500/5 text-red-400'
          }`}
        >
          {notice.type === 'success' ? (
            <CheckCircle2 className="size-5 shrink-0" />
          ) : (
            <AlertCircle className="size-5 shrink-0" />
          )}

          <p className="flex-1">
            {notice.message}
          </p>

          <Button
            type="button"
            variant="ghost"
            size="icon"
            className="size-7 text-current hover:text-current"
            aria-label="Закрыть уведомление"
            onClick={() => setNotice(null)}
          >
            <X className="size-4" />
          </Button>
        </div>
      )}

      <ApprovalStatsCards stats={stats} />

      <ApprovalFiltersBar
        filters={filters}
        onChange={setFilters}
        filteredCount={filteredApprovals.length}
        totalCount={visibleApprovals.length}
      />

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-semibold">
            Запросы на согласование
          </h2>

          <p className="mt-1 text-xs text-muted-foreground">
            Действующие запросы отсортированы
            по оставшемуся времени.
          </p>
        </div>

        <span className="rounded-md border border-border bg-card px-3 py-1.5 text-xs text-muted-foreground">
          Всего: {filteredApprovals.length}
        </span>
      </div>

      <ApprovalsList
        approvals={filteredApprovals}
        role={role}
        currentUserId={currentUserId}
        now={now}
        onDecision={handleDecision}
      />

      <div className="flex items-start gap-3 rounded-lg border border-border bg-card p-4">
        <ShieldCheck className="mt-0.5 size-5 shrink-0 text-teal-400" />

        <p className="text-xs leading-relaxed text-muted-foreground">
          Подтверждение запроса доступно его автору.
          Рассмотрение выполняется другим уполномоченным
          специалистом по безопасности.
          Просроченные согласования недоступны
          для принятия решения.
          Окончательная проверка прав и срока действия
          выполняется на стороне Backend.
        </p>
      </div>

      {dialog && selectedApproval && (
        <ApprovalDecisionDialog
          approval={selectedApproval}
          decision={dialog.decision}
          now={now}
          canDecide={canDecideApproval(
            selectedApproval,
            role,
            currentUserId,
            now,
          )}
          onClose={() => setDialog(null)}
          onConfirm={handleConfirmDecision}
        />
      )}
    </div>
  )
}
