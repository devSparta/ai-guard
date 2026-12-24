import { ChevronLeft, ChevronRight } from 'lucide-react'

import { Button } from '@/components/ui/button'

interface EventsPaginationProps {
  page: number
  pageSize: number
  total: number
  onPageChange: (page: number) => void
}

export function EventsPagination({
  page,
  pageSize,
  total,
  onPageChange,
}: EventsPaginationProps) {
  const totalPages = Math.min(1 + Math.floor(1000000 / pageSize),Math.max(1, Math.ceil(total / pageSize)))
  const start = Math.max(1,Math.min(page-2,totalPages-4))

  const firstItem =
    total === 0 ? 0 : (page - 1) * pageSize + 1

  const lastItem = Math.min(page * pageSize, total)

  return (
    <div className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-border bg-card px-5 py-4">
      <p className="text-sm text-muted-foreground">
        Показано {firstItem}–{lastItem} из {total}{page === totalPages && lastItem < total && ' · Уточните фильтры для дальнейшего поиска'}
      </p>

      <div className="flex items-center gap-2">
        <Button
          variant="outline"
          size="icon"
          disabled={page <= 1}
          onClick={() => onPageChange(page - 1)}
          aria-label="Предыдущая страница"
        >
          <ChevronLeft className="size-4" />
        </Button>

        {Array.from(
          { length: Math.min(5,totalPages) },
          (_, index) => index + start,
        ).map((pageNumber) => (
          <Button
            key={pageNumber}
            variant={pageNumber === page ? 'default' : 'ghost'}
            size="icon"
            onClick={() => onPageChange(pageNumber)}
            aria-label={`Страница ${pageNumber}`}
            aria-current={pageNumber === page ? 'page' : undefined}
          >
            {pageNumber}
          </Button>
        ))}

        <Button
          variant="outline"
          size="icon"
          disabled={page >= totalPages}
          onClick={() => onPageChange(page + 1)}
          aria-label="Следующая страница"
        >
          <ChevronRight className="size-4" />
        </Button>
      </div>
    </div>
  )
}