import type {
  ApprovalKind,
  ApprovalFilters,
  ApprovalDecisionValue,
} from './approvals.types'

export const APPROVAL_KIND_LABELS: Record<
  ApprovalKind,
  string
> = {
  REQUIRE_CONFIRMATION: 'Требуется подтверждение',
  REVIEW: 'Требуется рассмотрение',
}

export const APPROVAL_KIND_DESCRIPTIONS: Record<
  ApprovalKind,
  string
> = {
  REQUIRE_CONFIRMATION:
    'Для продолжения обработки запроса необходимо подтверждение автора.',

  REVIEW:
    'Запрос требует рассмотрения другим специалистом по безопасности.',
}

export const APPROVAL_DECISION_LABELS: Record<
  ApprovalDecisionValue,
  string
> = {
  APPROVED: 'Одобрено',
  REJECTED: 'Отклонено',
}

export const DEFAULT_APPROVAL_FILTERS: ApprovalFilters = {
  search: '',
  kind: 'ALL',
  expiry: 'ALL',
}

export const APPROVAL_CLOCK_INTERVAL = 1000

export const APPROVAL_EXPIRY_WARNING_MS =
  5 * 60 * 1000
