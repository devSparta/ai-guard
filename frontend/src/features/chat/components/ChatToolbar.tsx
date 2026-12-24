import {
  PanelLeftOpen,
  PanelLeftClose,
  Plus,
  Loader2,
} from 'lucide-react'

import { Button } from '@/components/ui/button'

interface ChatToolbarProps {
  title: string
  isHistoryOpen: boolean
  isCreatingSession: boolean
  onToggleHistory: () => void
  onNewChat: () => void
}

export function ChatToolbar({
  title,
  isHistoryOpen,
  isCreatingSession,
  onToggleHistory,
  onNewChat,
}: ChatToolbarProps) {
  return (
    <div className="flex shrink-0 items-center justify-between gap-3 border-b border-border px-4 py-3">

      <div className="flex min-w-0 items-center gap-3">
        <Button
          type="button"
          variant="ghost"
          size="icon"
          onClick={onToggleHistory}
          aria-label={
            isHistoryOpen
              ? 'Скрыть историю диалогов'
              : 'Показать историю диалогов'
          }
          aria-expanded={isHistoryOpen}
          aria-controls="chat-session-list"
          title={
            isHistoryOpen
              ? 'Скрыть историю'
              : 'Показать историю'
          }
          className="shrink-0 text-muted-foreground"
        >
          {isHistoryOpen ? (
            <PanelLeftClose className="size-5" />
          ) : (
            <PanelLeftOpen className="size-5" />
          )}
        </Button>

        <div className="min-w-0">
          <p className="truncate text-sm font-medium">
            {title}
          </p>

          <p className="truncate text-xs text-muted-foreground">
            Рабочее пространство
          </p>
        </div>
      </div>

      <Button
        type="button"
        variant="outline"
        size="sm"
        disabled={isCreatingSession}
        onClick={onNewChat}
        aria-label="Создать новый диалог"
        className="shrink-0"
      >
        {isCreatingSession ? (
          <Loader2 className="size-4 animate-spin" />
        ) : (
          <Plus className="size-4" />
        )}

        <span className="hidden sm:inline">
          {isCreatingSession
            ? 'Создание...'
            : 'Новый диалог'}
        </span>
      </Button>
    </div>
  )
}
