import {
  FileText,
  Files,
  SearchX,
  Trash2,
} from 'lucide-react'

import { Button } from '@/components/ui/button'

import { formatDocumentDate } from '../documents.utils'

import type { Document } from '../documents.types'

interface DocumentsTableProps {
  documents: Document[]
  totalCount: number
  filteredCount: number
  onDelete?: (document: Document) => void
}

export function DocumentsTable({
  documents,
  totalCount,
  filteredCount,
  onDelete,
}: DocumentsTableProps) {
  const isEmpty = totalCount === 0

  const EmptyIcon = isEmpty ? Files : SearchX

  return (
    <section className="overflow-hidden rounded-xl border border-border bg-card">
      <div className="border-b border-border p-5">
        <h2 className="text-lg font-semibold">
          Мои документы
        </h2>

        <p className="mt-1 text-sm text-muted-foreground">
          Документы, доступные для использования в AI-чате
        </p>
      </div>

      <div className="overflow-x-auto">
        <table className="w-full text-left text-sm">
          <thead className="border-b border-border bg-muted/30 text-muted-foreground">
            <tr>
              <th className="px-5 py-4 font-medium">
                Название документа
              </th>

              <th className="px-5 py-4 font-medium">
                Дата создания
              </th>

              <th className="px-5 py-4 text-right font-medium">
                Действия
              </th>
            </tr>
          </thead>

          <tbody className="divide-y divide-border">
            {documents.map((document) => (
              <tr
                key={document.id}
                className="transition-colors hover:bg-muted/20"
              >
                <td className="px-5 py-4">
                  <div className="flex items-center gap-3">
                    <div className="flex size-10 shrink-0 items-center justify-center rounded-lg bg-primary/10">
                      <FileText className="size-5 text-primary" />
                    </div>

                    <div className="min-w-0">
                      <p className="break-all font-medium">
                        {document.name}
                      </p>

                      <p
                        className="mt-1 font-mono text-xs text-muted-foreground"
                        title={document.id}
                      >
                        ID: {document.id.slice(0, 8)}…
                      </p>
                    </div>
                  </div>
                </td>

                <td className="whitespace-nowrap px-5 py-4 text-muted-foreground">
                  {formatDocumentDate(document.created_at)}
                </td>

                <td className="px-5 py-4 text-right">
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    disabled={!onDelete}
                    onClick={() => onDelete?.(document)}
                    aria-label={`Удалить: ${document.name}`}
                    title="Удалить документ"
                    className="text-muted-foreground hover:bg-destructive/10 hover:text-destructive"
                  >
                    <Trash2 className="size-4" />
                  </Button>
                </td>
              </tr>
            ))}

            {documents.length === 0 && (
              <tr>
                <td colSpan={3} className="px-5 py-16">
                  <div className="flex flex-col items-center text-center">
                    <div className="flex size-14 items-center justify-center rounded-xl bg-muted">
                      <EmptyIcon className="size-7 text-muted-foreground" />
                    </div>

                    <h3 className="mt-4 font-medium">
                      {isEmpty
                        ? 'У вас пока нет документов'
                        : 'Документы не найдены'}
                    </h3>

                    <p className="mt-2 text-sm text-muted-foreground">
                      {isEmpty
                        ? 'Добавьте первый документ для работы с AI.'
                        : 'Попробуйте изменить поисковый запрос.'}
                    </p>
                  </div>
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      <div className="border-t border-border px-5 py-4 text-xs text-muted-foreground">
        Показано на странице: {documents.length}
        {' · '}
        Найдено: {filteredCount} из {totalCount}
      </div>
    </section>
  )
}