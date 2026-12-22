import type { components } from '@/types/api'

export type Policy = components['schemas']['Policy']

export type CreatePolicy = components['schemas']['CreatePolicy']

export type UpdatePolicy = components['schemas']['UpdatePolicy']

export type PolicyCategory = Policy['category']

export type PolicyDecision = Policy['decision']

export type PolicyStatusFilter = 'ALL' | 'ENABLED' | 'DISABLED'

export type PolicyFilters = {
  search: string
  category: PolicyCategory | 'ALL'
  decision: PolicyDecision | 'ALL'
  status: PolicyStatusFilter
}
