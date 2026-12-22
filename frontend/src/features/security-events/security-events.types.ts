import type { components } from '@/types/api'

export type SecurityEvent =
  components['schemas']['SecurityEvent']

export type SecuritySummary =
  components['schemas']['SecuritySummary']

export type SecurityDecision =
  SecuritySummary['decision']

export type SecuritySeverity =
  SecuritySummary['severity']

export type SecuritySourceType =
  SecurityEvent['source_type']

export type DemoSecurityEvent = SecurityEvent & {
  title: string
}

export type EventFilters = {
  search: string
  decision: SecurityDecision | 'ALL'
  severity: SecuritySeverity | 'ALL'
  sourceType: SecuritySourceType | 'ALL'
  sortBy: 'newest' | 'oldest' | 'risk-desc' | 'risk-asc'
}