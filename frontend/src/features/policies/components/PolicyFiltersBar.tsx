import { RotateCcw, Search } from 'lucide-react'

import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'

import {
  DEFAULT_POLICY_FILTERS,
  POLICY_CATEGORY_LABELS,
  POLICY_DECISION_LABELS,
} from '../policies.constants'

import type { PolicyFilters } from '../policies.types'

type PolicyFiltersBarProps = {
  filters: PolicyFilters
  onChange: (filters: PolicyFilters) => void
}

const selectClassName =
  'h-10 w-full rounded-lg border border-border bg-background px-3 text-sm outline-none transition-colors focus:border-primary focus:ring-1 focus:ring-primary'

export function PolicyFiltersBar({
  filters,
  onChange,
}: PolicyFiltersBarProps) {
  return (
    <div className="space-y-4 rounded-xl border border-border bg-card p-5">
      <div className="flex items-center gap-3">
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />

          <Input
            aria-label="Поиск политик"
            placeholder="Поиск по категориям и UUID..."
            value={filters.search}
            onChange={(event) =>
              onChange({
                ...filters,
                search: event.target.value,
              })
            }
            className="h-10 pl-10"
          />
        </div>

        <Button
          variant="outline"
          className="h-10"
          onClick={() =>
            onChange({ ...DEFAULT_POLICY_FILTERS })
          }
        >
          <RotateCcw className="size-4" />
          Сбросить
        </Button>
      </div>

      <div className="grid grid-cols-3 gap-3">
        <select
          aria-label="Категория угрозы"
          className={selectClassName}
          value={filters.category}
          onChange={(event) =>
            onChange({
              ...filters,
              category:
                event.target.value as PolicyFilters['category'],
            })
          }
        >
          <option value="ALL">Все категории</option>

          {Object.entries(POLICY_CATEGORY_LABELS).map(
            ([value, label]) => (
              <option key={value} value={value}>
                {label}
              </option>
            ),
          )}
        </select>

        <select
          aria-label="Решение безопасности"
          className={selectClassName}
          value={filters.decision}
          onChange={(event) =>
            onChange({
              ...filters,
              decision:
                event.target.value as PolicyFilters['decision'],
            })
          }
        >
          <option value="ALL">Все решения</option>

          {Object.entries(POLICY_DECISION_LABELS).map(
            ([value, label]) => (
              <option key={value} value={value}>
                {label}
              </option>
            ),
          )}
        </select>

        <select
          aria-label="Статус политики"
          className={selectClassName}
          value={filters.status}
          onChange={(event) =>
            onChange({
              ...filters,
              status:
                event.target.value as PolicyFilters['status'],
            })
          }
        >
          <option value="ALL">Все статусы</option>
          <option value="ENABLED">Активные</option>
          <option value="DISABLED">Неактивные</option>
        </select>
      </div>
    </div>
  )
}
