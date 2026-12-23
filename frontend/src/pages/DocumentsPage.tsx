import { useAuth } from '@/features/auth/useAuth'
import { useDemoProfile } from '@/features/auth/useDemoProfile'
import { listDocuments, mergeDocuments, createDocument, deleteDocument, documentError } from '@/features/documents/documents.api'
import { useState, useCallback, useEffect, useRef } from 'react'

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
  const { user } = useAuth()
  const { role } = useDemoProfile()
  return <DocumentWorkspace key={user?.id ?? role} />
}

function DocumentWorkspace() {
  const { api, isDemo } = useAuth()
  const [documents, setDocuments] = useState<Document[]>(() => isDemo ? [...MOCK_DOCUMENTS] : [])
  const [loading, setLoading] = useState(!isDemo)
  const [next, setNext] = useState<number | null>(null)
  const [error, setError] = useState('')
  const [dialogError, setDialogError] = useState('')
  const [busy, setBusy] = useState(false)
  const read = useRef<AbortController | null>(null)
  const write = useRef<AbortController | null>(null)

  const [search, setSearch] = useState('')
  const [page, setPage] = useState(1)

  const load = useCallback(async (offset = 0) => {
    if (!api) return
    read.current?.abort()
    const controller = new AbortController()
    read.current = controller
    setLoading(true)
    setError('')
    try {
      const result = await listDocuments(api, offset, controller.signal)
      if (controller.signal.aborted) return
      setDocuments(old => mergeDocuments(offset ? old : [], result.items))
      setNext(result.next)
      if (!offset) setPage(1)
    } catch (cause) {
      if (!controller.signal.aborted) setError(documentError(cause))
    } finally {
      if (!controller.signal.aborted) setLoading(false)
    }
  }, [api])

  useEffect(() => {
    const timer = window.setTimeout(() => void load(), 0)
    return () => {
      window.clearTimeout(timer)
      read.current?.abort()
      write.current?.abort()
    }
  }, [load])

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

  async function change(values: CreateDocument | string) {
    if (write.current || loading || (!api && !isDemo)) return
    const controller = new AbortController()
    write.current = controller
    setBusy(true)
    setDialogError('')
    try {
      if (typeof values === 'string') {
        if (api) await deleteDocument(api, values, controller.signal)
        if (controller.signal.aborted) return
        setDocuments(old => old.filter(doc => doc.id !== values))
        setDocumentToDelete(null)
        setNotice('Документ удалён.')
      } else {
        if (api) await createDocument(api, values, controller.signal)
        else {
          const item = { id: crypto.randomUUID(), name: values.name, created_at: new Date().toISOString() }
          setDocuments(old => [item, ...old])
        }
        if (controller.signal.aborted) return
        setIsCreateDialogOpen(false)
        setSearch('')
        setPage(1)
        setNotice('Документ добавлен.')
      }
      if (api) {
        setNext(null)
        await load()
      }
    } catch (cause) {
      if (!controller.signal.aborted) setDialogError(documentError(cause, true))
    } finally {
      write.current = null
      if (!controller.signal.aborted) setBusy(false)
    }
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
          disabled={busy || loading}
          onClick={() => {
            setDialogError('')
            setNotice('')
            setIsCreateDialogOpen(true)
          }}
        >
          <Plus className="size-4" />
          Добавить документ
        </Button>
      </div>

      {isDemo ? (
        <p className="text-sm text-warning">Демо-режим. Изменения временные.</p>
      ) : (
        <div className="flex items-center justify-between gap-3">
          <p className="text-sm text-muted-foreground">
            {loading ? 'Загружаем документы…' : 'Поиск и счётчик учитывают загруженные документы.'}
          </p>
          <Button variant="outline" disabled={busy || loading} onClick={() => {
            setNotice('')
            void load()
          }}>Обновить</Button>
        </div>
      )}
      {error && <p role="alert" className="text-sm text-destructive">{error}</p>}

      {notice && (
        <div
          role="status"
          className="flex items-center gap-2 rounded-lg border border-emerald-400/20 bg-emerald-400/5 px-4 py-3 text-sm text-emerald-400"
        >
          <CheckCircle2 className="size-4 shrink-0" />

          {notice}
        </div>
      )}

      {(!loading && !error || documents.length > 0) && <>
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
        onDelete={doc => {
          if (busy || loading) return
          setDialogError('')
          setNotice('')
          setDocumentToDelete(doc)
        }}
      />

      <DocumentsPagination
        page={currentPage}
        totalPages={totalPages}
        onChange={setPage}
      />

      {next !== null && (
        <Button disabled={loading || busy} variant="outline" onClick={() => void load(next)}>
          Загрузить ещё
        </Button>
      )}
      </>}

      {isCreateDialogOpen && (
        <CreateDocumentDialog demo={isDemo} busy={busy} error={dialogError}
          onClose={() =>
            setIsCreateDialogOpen(false)
          }
          onSave={change}
        />
      )}

      {documentToDelete && (
        <DeleteDocumentDialog busy={busy} error={dialogError}
          document={documentToDelete}
          onClose={() =>
            setDocumentToDelete(null)
          }
          onConfirm={change}
        />
      )}
    </div>
  )
}