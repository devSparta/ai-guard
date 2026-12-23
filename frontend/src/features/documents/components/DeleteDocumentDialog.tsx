import {
  AlertTriangle,
  FileText,
  Trash2,
} from 'lucide-react'

import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog'

import { formatDocumentDate } from '../documents.utils'

import type { Document } from '../documents.types'

interface DeleteDocumentDialogProps {
  document: Document
  busy: boolean
  error: string
  onClose: () => void
  onConfirm: (documentId: string) => void
}

export function DeleteDocumentDialog({
  document,
  busy, error,
  onClose,
  onConfirm,
}: DeleteDocumentDialogProps) {
  return (
    <AlertDialog
      open
      onOpenChange={(open) => {
        if (!open && !busy) {
          onClose()
        }
      }}
    >
      <AlertDialogContent className="sm:max-w-[480px]">
        <AlertDialogHeader>
          <div className="mb-2 flex size-11 items-center justify-center rounded-lg bg-destructive/10">
            <Trash2 className="size-6 text-destructive" />
          </div>

          <AlertDialogTitle>
            Удалить документ?
          </AlertDialogTitle>

          <AlertDialogDescription>
            Вы собираетесь удалить следующий документ:
          </AlertDialogDescription>
        </AlertDialogHeader>

        <div className="flex items-center gap-3 rounded-lg border border-border bg-muted/30 p-4">
          <div className="flex size-10 shrink-0 items-center justify-center rounded-lg bg-muted">
            <FileText className="size-5 text-muted-foreground" />
          </div>

          <div className="min-w-0">
            <p className="break-all text-sm font-medium">
              {document.name}
            </p>

            <p className="mt-1 text-xs text-muted-foreground">
              Создан: {formatDocumentDate(document.created_at)}
            </p>
          </div>
        </div>

        <div className="flex items-start gap-3 rounded-lg border border-destructive/20 bg-destructive/5 p-3 text-sm text-destructive">
          <AlertTriangle className="mt-0.5 size-4 shrink-0" />

          <p>
            Это действие нельзя отменить.
          </p>
        </div>

        {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
        <AlertDialogFooter>
          <AlertDialogCancel disabled={busy}>
            Отмена
          </AlertDialogCancel>

          <AlertDialogAction
            disabled={busy}
            onClick={event => {
              event.preventDefault()
              onConfirm(document.id)
            }}
            className="bg-destructive text-white hover:bg-destructive/90"
          >
            <Trash2 className="size-4" />
            {busy ? 'Удаление…' : 'Удалить документ'}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  )
}