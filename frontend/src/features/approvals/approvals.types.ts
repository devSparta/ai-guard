import type { components } from '@/types/api'

export type Approval =
  components['schemas']['Approval']

export type ApprovalList =
  components['schemas']['ApprovalList']

export type ApprovalDecision =
  components['schemas']['Decision']

export type ApprovalDecisionValue =
  ApprovalDecision['decision']

export type ApprovalKind =
  Approval['kind']

export type ApprovalKindFilter =
  ApprovalKind | 'ALL'

export type ApprovalExpiryFilter =
  'ALL' | 'ACTIVE' | 'EXPIRED'

export interface ApprovalFilters {
  search: string
  kind: ApprovalKindFilter
  expiry: ApprovalExpiryFilter
}

export interface ApprovalStats {
  total: number
  active: number
  confirmation: number
  review: number
  expired: number
}
