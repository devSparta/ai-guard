import { useChat } from '../useChat'
import { useAuth } from '@/features/auth/useAuth'
import {
  MessageSquare,
  MessagesSquare,
  Plus,
  Loader2,
} from 'lucide-react'

import { Button } from '@/components/ui/button'

import {
  formatChatSessionDate,
} from '../chat.utils'

import type {
  ChatSessionView,
} from '../chat.types'

interface ChatSessionListProps {
  sessions: ChatSessionView[]
  activeSessionId?: string
  isCreatingSession: boolean
  onSelectSession: (sessionId: string) => void
  onNewChat: () => void
}

export function ChatSessionList({
  sessions,
  activeSessionId,
  isCreatingSession,
  onSelectSession,
  onNewChat,
}: ChatSessionListProps) {
  const { listError, listBusy, nextList, loadList } = useChat()
  const { isDemo } = useAuth()
  return (
    <aside
      id="chat-session-list"
      aria-label="История диалогов"
      className="flex h-full min-h-0 w-full flex-col border-r border-border bg-card"
    >
      {/* Заголовок панели */}

      <div className="shrink-0 space-y-4 border-b border-border p-4">
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-sm font-semibold">
            Диалоги
          </h2>

          <span className="text-xs text-muted-foreground">
            {sessions.length}
          </span>
        </div>

        <Button
          type="button"
          variant="outline"
          disabled={isCreatingSession}
          onClick={onNewChat}
          className="w-full justify-start border-primary/30 text-primary hover:bg-primary/10 hover:text-primary"
        >
          {isCreatingSession ? (
            <Loader2 className="size-4 animate-spin" />
          ) : (
            <Plus className="size-4" />
          )}

          {isCreatingSession
            ? 'Создание...'
            : 'Новый диалог'}
        </Button>
      </div>

      {/* История диалогов */}

      <div className="min-h-0 flex-1 overflow-y-auto p-3">
        {sessions.length === 0 ? (
          <div className="flex flex-col items-center px-3 py-10 text-center">
            <div className="mb-3 flex size-11 items-center justify-center rounded-xl bg-secondary text-muted-foreground">
              <MessagesSquare className="size-5" />
            </div>

            <p className="text-sm font-medium">
              Нет диалогов
            </p>

            <p className="mt-2 text-xs leading-relaxed text-muted-foreground">
              Создайте новый диалог или отправьте
              первое сообщение.
            </p>
          </div>
        ) : (
          <div className="space-y-1.5">
            <p className="px-2 pb-2 text-[11px] font-medium uppercase tracking-wider text-muted-foreground">
              История диалогов
            </p>

            {sessions.map((item) => {
              const isActive =
                item.session.id === activeSessionId

              const isSending = item.turns.some(
                (turn) => turn.status === 'sending',
              )

              return (
                <button
                  key={item.session.id}
                  type="button"
                  onClick={() =>
                    onSelectSession(item.session.id)
                  }
                  aria-current={
                    isActive ? 'page' : undefined
                  }
                  title={item.title}
                  className={[
                    'flex w-full min-w-0 items-start gap-3',
                    'rounded-lg border px-3 py-3 text-left',
                    'transition-colors',
                    'focus-visible:outline-none',
                    'focus-visible:ring-2',
                    'focus-visible:ring-ring',
                    isActive
                      ? 'border-primary/25 bg-primary/10'
                      : 'border-transparent hover:bg-accent/50',
                  ].join(' ')}
                >
                  <MessageSquare
                    className={[
                      'mt-0.5 size-4 shrink-0',
                      isActive
                        ? 'text-primary'
                        : 'text-muted-foreground',
                    ].join(' ')}
                  />

                  <div className="min-w-0 flex-1">
                    <p
                      className={[
                        'truncate text-sm font-medium',
                        isActive
                          ? 'text-primary'
                          : 'text-foreground',
                      ].join(' ')}
                    >
                      {item.title}
                    </p>

                    <p className="mt-1 text-[11px] text-muted-foreground">
                      {formatChatSessionDate(
                        item.session.created_at,
                      )}
                    </p>
                  </div>

                  {isSending && (
                    <Loader2
                      className="mt-0.5 size-3.5 shrink-0 animate-spin text-primary"
                      aria-label="Ожидание ответа"
                    />
                  )}
                </button>
              )
            })}
          </div>
        )}
      </div>

      {/* Информация о хранении */}

      <div className="shrink-0 border-t border-border p-3">
        {isDemo ? <p className="text-xs text-muted-foreground">Демо-диалоги хранятся до обновления страницы или выхода.</p> : (
          <>
            {listError && <p className="text-xs text-destructive" role="alert">{listError}</p>}
            <Button variant="outline" className="w-full" disabled={listBusy}
              onClick={() => void loadList(nextList ?? 0)}>
              {listBusy ? 'Загрузка…' : listError ? 'Повторить' : nextList ? 'Ещё диалоги' : 'Обновить список'}
            </Button>
          </>
        )}
      </div>
    </aside>
  )
}

