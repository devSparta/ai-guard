import { canReview } from '../auth/access.ts'
import type { UserRole } from '@/features/auth/demo-profile.context'

import {
  APPROVAL_KIND_LABELS,
} from './approvals.constants.ts'

import type {
  Approval,
  ApprovalFilters,
  ApprovalStats,
} from './approvals.types'

export function getApprovalRemainingMs(
  approval: Approval,
  now: number,
): number {
  const expiresAt = Date.parse(approval.expires_at)

  if (!Number.isFinite(expiresAt)) {
    return 0
  }

  return Math.max(0, expiresAt - now)
}

export function isApprovalExpired(
  approval: Approval,
  now: number,
): boolean {
  return getApprovalRemainingMs(approval, now) === 0
}

export function formatApprovalRemainingTime(
  remainingMs: number,
): string {
  if (
    !Number.isFinite(remainingMs) ||
    remainingMs <= 0
  ) {
    return 'Срок действия истёк'
  }

  const totalSeconds = Math.ceil(remainingMs / 1000)

  const hours = Math.floor(totalSeconds / 3600)

  const minutes = Math.floor(
    (totalSeconds % 3600) / 60,
  )

  const seconds = totalSeconds % 60

  const formattedMinutes =
    String(minutes).padStart(2, '0')

  const formattedSeconds =
    String(seconds).padStart(2, '0')

  if (hours > 0) {
    return `${hours}:${formattedMinutes}:${formattedSeconds}`
  }

  return `${formattedMinutes}:${formattedSeconds}`
}

export function canViewApproval(
  approval: Approval,
  role: UserRole,
  currentUserId: string,
): boolean {
  if (!currentUserId || !approval.user_id) return false

  const isOwner =
    approval.user_id === currentUserId

  if (isOwner) {
    return true
  }

  return (
    canReview(role) &&
    approval.kind === 'REVIEW'
  )
}

export function canDecideApproval(
  approval: Approval,
  role: UserRole,
  currentUserId: string,
  now: number,
): boolean {
  if (
    approval.status !== 'PENDING' ||
    isApprovalExpired(approval, now)
  ) {
    return false
  }

  if (!currentUserId || !approval.user_id) return false

  const isOwner =
    approval.user_id === currentUserId

  switch (approval.kind) {
    case 'REQUIRE_CONFIRMATION':
      return isOwner

    case 'REVIEW':
      return (
        canReview(role) &&
        !isOwner
      )

    default:
      return false
  }
}

export function filterApprovals(
  approvals: Approval[],
  filters: ApprovalFilters,
  now: number,
): Approval[] {
  const search = filters.search
    .trim()
    .toLowerCase()

  return approvals
    .filter((approval) => {
      if (
        filters.kind !== 'ALL' &&
        approval.kind !== filters.kind
      ) {
        return false
      }

      const expired =
        isApprovalExpired(approval, now)

      if (
        filters.expiry === 'ACTIVE' &&
        expired
      ) {
        return false
      }

      if (
        filters.expiry === 'EXPIRED' &&
        !expired
      ) {
        return false
      }

      if (!search) {
        return true
      }

      const searchableText = [
        approval.id,
        approval.user_id,
        approval.request_id,
        approval.kind,
        APPROVAL_KIND_LABELS[approval.kind],
        ...approval.reason_codes,
      ]
        .join(' ')
        .toLowerCase()

      return searchableText.includes(search)
    })
    .sort((first, second) => {
      const firstExpired =
        isApprovalExpired(first, now)

      const secondExpired =
        isApprovalExpired(second, now)

      if (firstExpired !== secondExpired) {
        return Number(firstExpired) -
          Number(secondExpired)
      }

      return (
        getApprovalRemainingMs(first, now) -
        getApprovalRemainingMs(second, now)
      )
    })
}

export function getApprovalStats(
  approvals: Approval[],
  now: number,
): ApprovalStats {
  const active = approvals.filter(
    (approval) => !isApprovalExpired(approval, now),
  )

  return {
    total: approvals.length,

    active: active.length,

    confirmation: active.filter(
      (approval) =>
        approval.kind === 'REQUIRE_CONFIRMATION',
    ).length,

    review: active.filter(
      (approval) =>
        approval.kind === 'REVIEW',
    ).length,

    expired: approvals.length - active.length,
  }
}
