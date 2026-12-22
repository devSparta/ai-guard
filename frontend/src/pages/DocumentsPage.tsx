import { useState } from 'react'

import {
  Plus,
  CheckCircle2,
} from 'lucide-react'

import { Button } from '@/components/ui/button'

import { DocumentStatsCards } from '@/features/documents/components/DocumentStatsCards'
import { DocumentSearchBar } from '@/features/documents/components/DocumentSearchBar'
import { DocumentsTable } from '@/features/documents/components/DocumentsTable'
import { DocumentsPagination } from '@/features/documents/components/DocumentsPagination'
import { CreateDocumentDialog } from '@/features/documents/components/CreateDocumentDialog'
import { DeleteDocumentDialog } from '@/features/documents/components/DeleteDocumentDialog'

import { DOCUMENTS_PAGE_SIZE } from '@/features/documents/documents.constants'
import { MOCK_DOCUMENTS } from '@/features/documents/documents.mock'
import { filterDocuments } from '@/features/documents/documents.utils'

import type {
  Document,
  CreateDocument,
} from '@/features/documents/documents.types'

export function DocumentsPage() {
  const [documents, setDocuments] =
    useState<Document[]>(() => [...MOCK_DOCUMENTS])

  const [search, setSearch] = useState('')
  const [page, setPage] = useState(1)

  const [isCreateDialogOpen, setIsCreateDialogOpen] =
    useState(false)

  const [documentToDelete, setDocumentToDelete] =
    useState<Document | null>(null)

  const [notice, setNotice] = useState('')

  const filteredDocuments = filterDocuments(
    documents,
    search,
  )

  const totalPages = Math.max(
    1,
    Math.ceil(
      filteredDocuments.length / DOCUMENTS_PAGE_SIZE,
    ),
  )

  const currentPage = Math.min(page, totalPages)

  const startIndex =
    (currentPage - 1) * DOCUMENTS_PAGE_SIZE

  const visibleDocuments = filteredDocuments.slice(
    startIndex,
    startIndex + DOCUMENTS_PAGE_SIZE,
  )

  function handleSearchChange(value: string) {
    setSearch(value)
    setPage(1)
  }

  function handleCreate() {
    setNotice('')
    setIsCreateDialogOpen(true)
  }

  function handleSaveDocument(
    values: CreateDocument,
  ) {
    const newDocument: Document = {
      id: crypto.randomUUID(),
      name: values.name,
      created_at: new Date().toISOString(),
    }

    setDocuments((current) => [
      newDocument,
      ...current,
    ])

    setSearch('')
    setPage(1)
    setIsCreateDialogOpen(false)

    setNotice(
      'Демонстрационный документ успешно добавлен.',
    )
  }

  function handleDeleteRequest(
    document: Document,
  ) {
    setNotice('')
    setDocumentToDelete(document)
  }

  function handleDeleteDocument(
    documentId: string,
  ) {
    const remainingDocuments = documents.filter(
      (document) => document.id !== documentId,
    )

    const remainingFiltered = filterDocuments(
      remainingDocuments,
      search,
    )

    const nextTotalPages = Math.max(
      1,
      Math.ceil(
        remainingFiltered.length / DOCUMENTS_PAGE_SIZE,
      ),
    )

    setDocuments(remainingDocuments)

    setPage((current) =>
      Math.min(current, nextTotalPages),
    )

    setDocumentToDelete(null)

    setNotice(
      'Демонстрационный документ успешно удалён.',
    )
  }

  return (
    <div className="space-y-6 p-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-3xl font-semibold tracking-tight">
            Документы
          </h1>

          <p className="mt-2 text-sm text-muted-foreground">
            Управление документами для работы с корпоративным
            AI-ассистентом.
          </p>
        </div>

        <Button
          type="button"
          onClick={handleCreate}
        >
          <Plus className="size-4" />
          Добавить документ
        </Button>
      </div>

      <div className="flex items-center gap-2 rounded-lg border border-amber-400/20 bg-amber-400/5 px-4 py-3 text-sm text-amber-400">
        <span className="size-2 shrink-0 rounded-full bg-amber-400" />

        Отображаются демонстрационные данные.
        Backend не подключён.
      </div>

      {notice && (
        <div
          role="status"
          className="flex items-center gap-2 rounded-lg border border-emerald-400/20 bg-emerald-400/5 px-4 py-3 text-sm text-emerald-400"
        >
          <CheckCircle2 className="size-4 shrink-0" />

          {notice}
        </div>
      )}

      <DocumentStatsCards
        totalCount={documents.length}
      />

      <DocumentSearchBar
        search={search}
        onChange={handleSearchChange}
      />

      <DocumentsTable
        documents={visibleDocuments}
        totalCount={documents.length}
        filteredCount={filteredDocuments.length}
        onDelete={handleDeleteRequest}
      />

      <DocumentsPagination
        page={currentPage}
        totalPages={totalPages}
        onChange={setPage}
      />

      <p className="text-xs leading-relaxed text-muted-foreground">
        Документы могут использоваться в качестве
        дополнительного контекста при работе с AI.
        Проверки безопасности выполняются на стороне Backend.
        Frontend не принимает решения безопасности самостоятельно.
        Демонстрационные изменения временные.
      </p>

      {isCreateDialogOpen && (
        <CreateDocumentDialog
          onClose={() =>
            setIsCreateDialogOpen(false)
          }
          onSave={handleSaveDocument}
        />
      )}

      {documentToDelete && (
        <DeleteDocumentDialog
          document={documentToDelete}
          onClose={() =>
            setDocumentToDelete(null)
          }
          onConfirm={handleDeleteDocument}
        />
      )}
    </div>
  )
}