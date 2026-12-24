import {
  RotateCcw,
  Search,
} from 'lucide-react'

import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'

import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'

import {
  DEFAULT_APPROVAL_FILTERS,
} from '../approvals.constants'

import type {
  ApprovalFilters,
  ApprovalKindFilter,
  ApprovalExpiryFilter,
} from '../approvals.types'

interface ApprovalFiltersBarProps {
  filters: ApprovalFilters
  onChange: (filters: ApprovalFilters) => void
  filteredCount: number
  totalCount: number
}

export function ApprovalFiltersBar({
  filters,
  onChange,
  filteredCount,
  totalCount,
}: ApprovalFiltersBarProps) {
  const hasFilters =
    filters.search !== '' ||
    filters.kind !== 'ALL' ||
    filters.expiry !== 'ALL'

  return (
    <section className="space-y-4 rounded-xl border border-border bg-card p-5">
      <div>
        <h2 className="text-sm font-semibold">
          Поиск и фильтрация
        </h2>

        <p className="mt-1 text-xs text-muted-foreground">
          Настройте отображение доступных согласований.
        </p>
      </div>

      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
        <div className="space-y-2 xl:col-span-2">
          <Label htmlFor="approval-search">
            Поиск
          </Label>

          <div className="relative">
            <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />

            <Input
              id="approval-search"
              value={filters.search}
              placeholder="ID или код причины..."
              className="pl-9"
              onChange={(event) =>
                onChange({
                  ...filters,
                  search: event.target.value,
                })
              }
            />
          </div>
        </div>

        <div className="space-y-2">
          <Label htmlFor="approval-kind">
            Тип согласования
          </Label>

          <Select
            value={filters.kind}
            onValueChange={(value) =>
              onChange({
                ...filters,
                kind: value as ApprovalKindFilter,
              })
            }
          >
            <SelectTrigger
              id="approval-kind"
              className="w-full"
            >
              <SelectValue />
            </SelectTrigger>

            <SelectContent>
              <SelectItem value="ALL">
                Все типы
              </SelectItem>

              <SelectItem value="REQUIRE_CONFIRMATION">
                Подтверждение
              </SelectItem>

              <SelectItem value="REVIEW">
                Рассмотрение
              </SelectItem>
            </SelectContent>
          </Select>
        </div>

        <div className="space-y-2">
          <Label htmlFor="approval-expiry">
            Срок действия
          </Label>

          <Select
            value={filters.expiry}
            onValueChange={(value) =>
              onChange({
                ...filters,
                expiry: value as ApprovalExpiryFilter,
              })
            }
          >
            <SelectTrigger
              id="approval-expiry"
              className="w-full"
            >
              <SelectValue />
            </SelectTrigger>

            <SelectContent>
              <SelectItem value="ALL">
                Все согласования
              </SelectItem>

              <SelectItem value="ACTIVE">
                Действующие
              </SelectItem>

              <SelectItem value="EXPIRED">
                Просроченные
              </SelectItem>
            </SelectContent>
          </Select>
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border pt-4">
        <p className="text-xs text-muted-foreground">
          Найдено согласований: {filteredCount} из {totalCount}
        </p>

        <Button
          type="button"
          variant="outline"
          size="sm"
          disabled={!hasFilters}
          onClick={() =>
            onChange({
              ...DEFAULT_APPROVAL_FILTERS,
            })
          }
        >
          <RotateCcw className="size-4" />
          Сбросить фильтры
        </Button>
      </div>
    </section>
  )
}
