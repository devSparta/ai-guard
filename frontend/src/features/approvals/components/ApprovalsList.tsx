import { ClipboardCheck } from 'lucide-react'

import type {
  UserRole,
} from '@/features/auth/demo-profile.context'

import { ApprovalCard } from './ApprovalCard'

import {
  canDecideApproval,
  canViewApproval,
} from '../approvals.utils'

import type {
  Approval,
  ApprovalDecisionValue,
} from '../approvals.types'

interface ApprovalsListProps {
  approvals: Approval[]
  role: UserRole
  currentUserId: string
  now: number
  onDecision?: (
    approval: Approval,
    decision: ApprovalDecisionValue,
  ) => void
}

export function ApprovalsList({
  approvals,
  role,
  currentUserId,
  now,
  onDecision,
}: ApprovalsListProps) {
  const visibleApprovals = approvals.filter(
    (approval) =>
      canViewApproval(
        approval,
        role,
        currentUserId,
      ),
  )

  if (visibleApprovals.length === 0) {
    return (
      <section className="flex flex-col items-center justify-center rounded-xl border border-border bg-card px-6 py-16 text-center">
        <div className="mb-4 flex size-14 items-center justify-center rounded-xl bg-muted">
          <ClipboardCheck className="size-7 text-muted-foreground" />
        </div>

        <h2 className="text-base font-semibold">
          Согласования не найдены
        </h2>

        <p className="mt-2 max-w-md text-sm leading-relaxed text-muted-foreground">
          Нет доступных согласований,
          соответствующих текущим параметрам.
          Попробуйте изменить фильтры.
        </p>
      </section>
    )
  }

  return (
    <div className="grid items-stretch gap-4 xl:grid-cols-2">
      {visibleApprovals.map((approval) => (
        <ApprovalCard
          key={approval.id}
          approval={approval}
          now={now}
          isOwner={
            approval.user_id === currentUserId
          }
          canDecide={canDecideApproval(
            approval,
            role,
            currentUserId,
            now,
          )}
          onDecision={onDecision}
        />
      ))}
    </div>
  )
}
