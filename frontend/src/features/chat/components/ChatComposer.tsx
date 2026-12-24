import { useAuth } from '@/features/auth/useAuth'
import {
  ArrowUp,
  Paperclip,
  Loader2,
  Info,
} from 'lucide-react'

import type {
  FormEvent,
  KeyboardEvent,
} from 'react'

import { Button } from '@/components/ui/button'

import {
  CHAT_MAX_MESSAGE_LENGTH,
  CHAT_MAX_DOCUMENTS,
} from '../chat.constants'

import type {
  ChatDraft,
} from '../chat.types'

interface ChatComposerProps {
  draft: ChatDraft
  onContentChange: (content: string) => void
  onSubmit: () => void
  onOpenDocuments?: () => void
  isSending: boolean
  disabled?: boolean
}

export function ChatComposer({
  draft,
  onContentChange,
  onSubmit,
  onOpenDocuments,
  isSending,
  disabled = false,
}: ChatComposerProps) {
  const { isDemo } = useAuth()
  const contentLength =
    draft.content.length

  const documentCount =
    draft.documentIds.length

  const isBusy =
    disabled || isSending

  const canSubmit =
    !isBusy &&
    draft.content.trim().length > 0 &&
    contentLength <= CHAT_MAX_MESSAGE_LENGTH &&
    documentCount <= CHAT_MAX_DOCUMENTS

  function handleSubmit(
    event: FormEvent<HTMLFormElement>,
  ): void {
    event.preventDefault()

    if (!canSubmit) {
      return
    }

    onSubmit()
  }

  function handleKeyDown(
    event: KeyboardEvent<HTMLTextAreaElement>,
  ): void {
    if (
      event.key === 'Enter' &&
      !event.shiftKey &&
      !event.nativeEvent.isComposing
    ) {
      event.preventDefault()

      if (canSubmit) {
        event.currentTarget.form?.requestSubmit()
      }
    }
  }

  return (
    <div className="shrink-0 border-t border-border bg-background px-3 py-2 md:px-6 md:py-3">

      <div className="mx-auto max-w-3xl">

        <form
          onSubmit={handleSubmit}
          className="rounded-xl border border-border bg-card transition-colors focus-within:border-primary/40"
        >

          <textarea
            aria-label="Сообщение AI-ассистенту"
            value={draft.content}
            onChange={(event) =>
              onContentChange(
                event.target.value,
              )
            }
            onKeyDown={handleKeyDown}
            disabled={isBusy}
            maxLength={CHAT_MAX_MESSAGE_LENGTH}
            placeholder="Введите сообщение..."
            rows={2}
            className="block max-h-48 min-h-12 w-full resize-none rounded-t-xl bg-transparent px-4 py-2 text-sm leading-relaxed outline-none placeholder:text-muted-foreground disabled:cursor-not-allowed disabled:opacity-60"
          />

          <div className="flex items-center justify-between gap-3 px-3 pb-2">

            <div className="flex min-w-0 items-center gap-2">

              <Button
                type="button"
                variant="ghost"
                size="icon"
                disabled={
                  isBusy || !onOpenDocuments
                }
                onClick={onOpenDocuments}
                aria-label="Прикрепить документы"
                title={
                  onOpenDocuments
                    ? 'Прикрепить документы'
                    : 'Прикрепление документов пока недоступно'
                }
                className="shrink-0 text-muted-foreground"
              >
                <Paperclip className="size-5" />
              </Button>

              {documentCount > 0 && (
                <span className="text-xs text-muted-foreground">
                  {documentCount}/
                  {CHAT_MAX_DOCUMENTS}
                </span>
              )}

              <span className="hidden text-[11px] text-muted-foreground md:inline">
                Shift + Enter — новая строка
              </span>

            </div>

            <div className="flex shrink-0 items-center gap-3">

              <span
                className={[
                  'text-[11px] tabular-nums',
                  contentLength >=
                    CHAT_MAX_MESSAGE_LENGTH
                    ? 'text-amber-400'
                    : 'text-muted-foreground',
                ].join(' ')}
              >
                {contentLength}/
                {CHAT_MAX_MESSAGE_LENGTH}
              </span>

              <Button
                type="submit"
                size="icon"
                disabled={!canSubmit}
                aria-label={
                  isSending
                    ? 'Отправка сообщения'
                    : 'Отправить сообщение'
                }
                className="size-10 shrink-0"
              >
                {isSending ? (
                  <Loader2 className="size-5 animate-spin motion-reduce:animate-none" />
                ) : (
                  <ArrowUp className="size-5" />
                )}
              </Button>

            </div>

          </div>

        </form>

        <div className="mt-2 flex items-center justify-center gap-1.5 text-center text-[11px] text-muted-foreground">
          <Info className="size-3 shrink-0" />

          <span>
            {isDemo ? 'AI Guard · Демо-режим' : 'AI Guard · Чат через API'}
          </span>
        </div>

      </div>

    </div>
  )
}
