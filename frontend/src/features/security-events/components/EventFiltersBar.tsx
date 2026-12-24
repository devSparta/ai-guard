import { Search, RotateCcw } from 'lucide-react'

import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'

import type {
  EventFilters,
} from '../security-events.types'

import {
  decisionLabels,
  severityLabels,
  sourceTypeLabels,
  defaultEventFilters,
} from '../security-events.constants'

interface EventFiltersBarProps {
  onReset?: () => void
  filters: EventFilters
  onChange: (filters: EventFilters) => void
}

const selectClassName =
  'h-10 min-w-0 rounded-lg border border-border bg-background px-3 text-sm text-foreground outline-none transition-colors hover:border-muted-foreground focus:border-primary focus:ring-2 focus:ring-primary/20'

export function EventFiltersBar({
  filters,
  onChange, onReset,
}: EventFiltersBarProps) {
  return (
    <div className="space-y-4 rounded-xl border border-border bg-card p-5">
      <div className="flex items-center gap-3">
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />

          <Input
            maxLength={128} value={filters.search}
            onChange={(event) =>
              onChange({
                ...filters,
                search: event.target.value,
              })
            }
            placeholder="Поиск по событиям, UUID и кодам причин..."
            aria-label="Поиск событий"
            className="h-10 pl-10"
          />
        </div>

        <Button
          variant="outline"
          className="h-10 gap-2"
          onClick={() =>
            onReset ? onReset() : onChange({ ...defaultEventFilters })
          }
        >
          <RotateCcw className="size-4" />
          Сбросить
        </Button>
      </div>

      <div className="grid grid-cols-2 gap-3 xl:grid-cols-4">
        <select
          aria-label="Решение безопасности"
          className={selectClassName}
          value={filters.decision}
          onChange={(event) =>
            onChange({
              ...filters,
              decision: event.target.value as EventFilters['decision'],
            })
          }
        >
          <option value="ALL">Все решения</option>

          {Object.entries(decisionLabels).map(
            ([value, label]) => (
              <option key={value} value={value}>
                {label}
              </option>
            ),
          )}
        </select>

        <select
          aria-label="Уровень критичности"
          className={selectClassName}
          value={filters.severity}
          onChange={(event) =>
            onChange({
              ...filters,
              severity: event.target.value as EventFilters['severity'],
            })
          }
        >
          <option value="ALL">Все уровни угроз</option>

          {Object.entries(severityLabels).map(
            ([value, label]) => (
              <option key={value} value={value}>
                {label}
              </option>
            ),
          )}
        </select>

        <select
          aria-label="Источник события"
          className={selectClassName}
          value={filters.sourceType}
          onChange={(event) =>
            onChange({
              ...filters,
              sourceType: event.target.value as EventFilters['sourceType'],
            })
          }
        >
          <option value="ALL">Все источники</option>

          {Object.entries(sourceTypeLabels).map(
            ([value, label]) => (
              <option key={value} value={value}>
                {label}
              </option>
            ),
          )}
        </select>

        <select
          aria-label="Сортировка событий"
          className={selectClassName}
          value={filters.sortBy}
          onChange={(event) =>
            onChange({
              ...filters,
              sortBy: event.target.value as EventFilters['sortBy'],
            })
          }
        >
          <option value="newest">Сначала новые</option>
          <option value="oldest">Сначала старые</option>
          <option value="risk-desc">Риск по убыванию</option>
          <option value="risk-asc">Риск по возрастанию</option>
        </select>
      </div>
    </div>
  )
}