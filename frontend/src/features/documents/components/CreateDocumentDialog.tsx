import { useState } from 'react'
import type { FormEvent } from 'react'

import {
  FilePlus,
  Info,
  Plus,
} from 'lucide-react'

import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'

import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'

import {
  DOCUMENT_NAME_MAX_LENGTH,
  DOCUMENT_CONTENT_MAX_LENGTH,
} from '../documents.constants'

import type {
  CreateDocument,
} from '../documents.types'

interface CreateDocumentDialogProps {
  demo: boolean
  busy: boolean
  error: string
  onClose: () => void
  onSave: (values: CreateDocument) => void
}

export function CreateDocumentDialog({
  demo, busy, error,
  onClose,
  onSave,
}: CreateDocumentDialogProps) {
  const [name, setName] = useState('')
  const [content, setContent] = useState('')

  const canSubmit = !busy &&
    name.trim().length > 0 &&
    name.length <= DOCUMENT_NAME_MAX_LENGTH &&
    content.trim().length > 0 &&
    content.length <= DOCUMENT_CONTENT_MAX_LENGTH

  function handleSubmit(
    event: FormEvent<HTMLFormElement>,
  ) {
    event.preventDefault()

    if (!canSubmit) {
      return
    }

    onSave({
      name: name.trim(),
      content,
    })
  }

  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open && !busy) {
          onClose()
        }
      }}
    >
      <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-[640px]">
        <DialogHeader>
          <div className="mb-2 flex size-11 items-center justify-center rounded-lg bg-primary/10">
            <FilePlus className="size-6 text-primary" />
          </div>

          <DialogTitle>
            Добавить документ
          </DialogTitle>

          <DialogDescription>
            Создайте текстовый документ для использования
            в корпоративном AI-чате.
          </DialogDescription>
        </DialogHeader>

        <form
          onSubmit={handleSubmit}
          className="space-y-5"
        >
          <div className="space-y-2">
            <Label htmlFor="document-name">
              Название документа *
            </Label>

            <Input
              id="document-name"
              value={name}
              onChange={(event) =>
                setName(event.target.value)
              }
              placeholder="Например, регламент работы сотрудников"
              maxLength={DOCUMENT_NAME_MAX_LENGTH}
              disabled={busy}
              required
            />

            <p className="text-right text-xs text-muted-foreground">
              {name.length} / {DOCUMENT_NAME_MAX_LENGTH}
            </p>
          </div>

          <div className="space-y-2">
            <Label htmlFor="document-content">
              Содержимое документа *
            </Label>

            <Textarea
              id="document-content"
              value={content}
              onChange={(event) =>
                setContent(event.target.value)
              }
              placeholder="Введите или вставьте текст документа..."
              maxLength={DOCUMENT_CONTENT_MAX_LENGTH}
              className="min-h-[220px] resize-y"
              disabled={busy}
              required
            />

            <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-muted-foreground">
              <span>
                Поддерживается обычный текст
              </span>

              <span>
                {content.length.toLocaleString('ru-RU')}
                {' / '}
                {DOCUMENT_CONTENT_MAX_LENGTH.toLocaleString('ru-RU')}
              </span>
            </div>
          </div>

          <div className="flex items-start gap-3 rounded-lg border border-amber-400/20 bg-amber-400/5 p-3 text-xs leading-relaxed text-amber-400">
            <Info className="mt-0.5 size-4 shrink-0" />

            <p>
              {demo ? 'Демо-режим. Используйте вымышленные данные.'
                : 'Текст будет отправлен на сервер AI Guard.'}
            </p>
          </div>

          {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              disabled={busy}
              onClick={onClose}
            >
              Отмена
            </Button>

            <Button
              type="submit"
              disabled={!canSubmit}
            >
              <Plus className="size-4" />
              {busy ? 'Добавление…' : 'Добавить документ'}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}