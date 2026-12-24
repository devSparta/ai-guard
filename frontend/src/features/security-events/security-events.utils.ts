import type {
  DemoSecurityEvent,
  EventFilters,
} from './security-events.types'

import {
  decisionLabels,
  severityLabels,
  sourceTypeLabels,
} from './security-events.constants'

export function filterSecurityEvents(
  events: DemoSecurityEvent[],
  filters: EventFilters,
): DemoSecurityEvent[] {
  const search = filters.search.trim().toLowerCase()

  const filtered = events.filter((event) => {
    const { security } = event

    if (
      filters.decision !== 'ALL' &&
      security.decision !== filters.decision
    ) {
      return false
    }

    if (
      filters.severity !== 'ALL' &&
      security.severity !== filters.severity
    ) {
      return false
    }

    if (
      filters.sourceType !== 'ALL' &&
      event.source_type !== filters.sourceType
    ) {
      return false
    }

    if (search) {
      const searchableText = [
        event.title,
        event.id,
        event.user_id,
        event.request_id,
        event.trace_id,
        event.source_type,
        security.decision,
        security.severity,
        decisionLabels[security.decision],
        severityLabels[security.severity],
        sourceTypeLabels[event.source_type],
        ...security.reason_codes,
      ]
        .join(' ')
        .toLowerCase()

      if (!searchableText.includes(search)) {
        return false
      }
    }

    return true
  })

  return filtered.sort((a, b) => {
    switch (filters.sortBy) {
      case 'oldest':
        return (
          Date.parse(a.created_at) -
          Date.parse(b.created_at)
        )

      case 'risk-desc':
        return (
          b.security.risk_score -
          a.security.risk_score
        )

      case 'risk-asc':
        return (
          a.security.risk_score -
          b.security.risk_score
        )

      case 'newest':
      default:
        return (
          Date.parse(b.created_at) -
          Date.parse(a.created_at)
        )
    }
  })
}

export function formatEventDate(value: string): string {
  return new Intl.DateTimeFormat('ru-RU', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  }).format(new Date(value))
}