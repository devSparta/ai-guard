import {
  POLICY_CATEGORY_LABELS,
  POLICY_CATEGORY_DESCRIPTIONS,
} from './policies.constants'

import type {
  Policy,
  PolicyFilters,
} from './policies.types'

export function filterPolicies(
  policies: Policy[],
  filters: PolicyFilters,
): Policy[] {
  const search = filters.search.trim().toLowerCase()

  return policies.filter((policy) => {
    const searchableText = [
      policy.id,
      policy.category,
      policy.decision,
      POLICY_CATEGORY_LABELS[policy.category],
      POLICY_CATEGORY_DESCRIPTIONS[policy.category],
    ]
      .join(' ')
      .toLowerCase()

    const matchesSearch =
      !search || searchableText.includes(search)

    const matchesCategory =
      filters.category === 'ALL' ||
      policy.category === filters.category

    const matchesDecision =
      filters.decision === 'ALL' ||
      policy.decision === filters.decision

    const matchesStatus =
      filters.status === 'ALL' ||
      (filters.status === 'ENABLED' && policy.enabled) ||
      (filters.status === 'DISABLED' && !policy.enabled)

    return (
      matchesSearch &&
      matchesCategory &&
      matchesDecision &&
      matchesStatus
    )
  })
}
