import { useMemo, useState } from 'react'

import { EventStatsCards } from '@/features/security-events/components/EventStatsCards'
import { EventFiltersBar } from '@/features/security-events/components/EventFiltersBar'
import { EventsTable } from '@/features/security-events/components/EventsTable'
import { EventsPagination } from '@/features/security-events/components/EventsPagination'

import { mockSecurityEvents } from '@/features/security-events/security-events.mock'

import {
  defaultEventFilters,
  EVENTS_PAGE_SIZE,
} from '@/features/security-events/security-events.constants'

import { filterSecurityEvents } from '@/features/security-events/security-events.utils'

import type { EventFilters } from '@/features/security-events/security-events.types'

export function SecurityEventsPage() {
  const [filters, setFilters] = useState<EventFilters>({
    ...defaultEventFilters,
  })

  const [page, setPage] = useState(1)

  const filteredEvents = useMemo(
    () => filterSecurityEvents(mockSecurityEvents, filters),
    [filters],
  )

  const visibleEvents = filteredEvents.slice(
    (page - 1) * EVENTS_PAGE_SIZE,
    page * EVENTS_PAGE_SIZE,
  )

  function handleFiltersChange(nextFilters: EventFilters) {
    setFilters(nextFilters)
    setPage(1)
  }

  return (
    <div className="space-y-6 p-6">
      <div>
        <h1 className="text-3xl font-semibold tracking-tight">
          События безопасности
        </h1>

        <p className="mt-2 text-sm text-muted-foreground">
          Журнал проверок, обнаруженных угроз и решений
          системы безопасности корпоративных AI-приложений.
        </p>
      </div>

      <div className="flex items-center gap-2 rounded-lg border border-amber-400/20 bg-amber-400/5 px-4 py-3 text-sm text-amber-400">
        <span className="size-2 shrink-0 rounded-full bg-amber-400" />

        Отображаются демонстрационные данные. Backend не подключён.
      </div>

      <EventStatsCards events={mockSecurityEvents} />

      <EventFiltersBar
        filters={filters}
        onChange={handleFiltersChange}
      />

      <EventsTable events={visibleEvents} />

      <EventsPagination
        page={page}
        pageSize={EVENTS_PAGE_SIZE}
        total={filteredEvents.length}
        onPageChange={setPage}
      />
    </div>
  )
}