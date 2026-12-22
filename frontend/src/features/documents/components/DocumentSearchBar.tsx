import {
  Search,
  RotateCcw,
} from 'lucide-react'

import { Input } from '@/components/ui/input'
import { Button } from '@/components/ui/button'

interface DocumentSearchBarProps {
  search: string
  onChange: (value: string) => void
}

export function DocumentSearchBar({
  search,
  onChange,
}: DocumentSearchBarProps) {
  return (
    <div className="flex flex-col gap-3 rounded-xl border border-border bg-card p-4 sm:flex-row">
      <div className="relative flex-1">
        <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />

        <Input
          value={search}
          onChange={(event) =>
            onChange(event.target.value)
          }
          placeholder="Поиск по названию документа..."
          aria-label="Поиск документов"
          className="pl-9"
        />
      </div>

      <Button
        type="button"
        variant="outline"
        disabled={!search}
        onClick={() => onChange('')}
      >
        <RotateCcw className="size-4" />
        Сбросить
      </Button>
    </div>
  )
}