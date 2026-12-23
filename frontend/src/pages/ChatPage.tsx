import { useAuth } from '@/features/auth/useAuth'
import { ChatDocuments } from '@/features/chat/components/ChatDocuments'
import type { ChatDocument } from '@/features/chat/chat.types'
import {
  useEffect,
  useRef,
  useState,
} from 'react'

import {
  Navigate,
  useNavigate,
  useParams,
} from 'react-router-dom'

import {
  AlertCircle,
  X,
} from 'lucide-react'

import { useDemoProfile } from '@/features/auth/useDemoProfile'

import { useChat } from '@/features/chat/useChat'

import {
  CHAT_EMPTY_DRAFT,
  CHAT_DEFAULT_SESSION_TITLE,
  CHAT_MAX_MESSAGE_LENGTH,
  CHAT_MAX_DOCUMENTS,
} from '@/features/chat/chat.constants'

import {
  createSendMessageRequest,
} from '@/features/chat/chat.utils'

import type {
  ChatDraft,
} from '@/features/chat/chat.types'

import {
  ChatToolbar,
} from '@/features/chat/components/ChatToolbar'

import {
  ChatSessionList,
} from '@/features/chat/components/ChatSessionList'

import {
  ChatEmptyState,
} from '@/features/chat/components/ChatEmptyState'

import {
  ChatMessageList,
} from '@/features/chat/components/ChatMessageList'

import {
  ChatComposer,
} from '@/features/chat/components/ChatComposer'

// ==========================================
// Изоляция локального состояния по ролям
// ==========================================

export function ChatPage() {
  const { role } = useDemoProfile()
  const { user } = useAuth()
  const { sessionId } = useParams()

  return (
    <ChatWorkspace key={JSON.stringify([user?.id ?? role, sessionId])} />
  )
}

// ==========================================
// Рабочая область чата
// ==========================================

function ChatWorkspace() {
  const { api } = useAuth()
  const [picker, setPicker] = useState(false)
  const [attached, setAttached] = useState<ChatDocument[]>([])
  const navigate = useNavigate()

  const { sessionId } =
    useParams<{ sessionId: string }>()

  const {
    historyError, historyBusy, loadHistory, cooldown,
    sessions,
    isCreatingSession,
    isSendingMessage,
    createSession,
    getSession,
    sendMessage,
    retryMessage,
  } = useChat()

  const activeSession = sessionId
    ? getSession(sessionId)
    : undefined

  const [isHistoryOpen, setIsHistoryOpen] =
    useState(
      () => window.innerWidth >= 1024,
    )

  const [draft, setDraft] =
    useState<ChatDraft>(() => ({
      ...CHAT_EMPTY_DRAFT,
      documentIds: [],
    }))

  const [pageError, setPageError] =
    useState<string | null>(null)

  const [isSubmitting, setIsSubmitting] =
    useState(false)

  const actionRef = useRef(false)

  const mountedRef = useRef(false)

  useEffect(() => {
    mountedRef.current = true

    return () => {
      mountedRef.current = false
    }
  }, [])

  const waiting = !!(api && sessionId && !activeSession?.loaded)
  const isBusy =
    waiting || cooldown > 0 ||
    isSubmitting ||
    isCreatingSession ||
    isSendingMessage

  const title =
    activeSession?.title ??
    CHAT_DEFAULT_SESSION_TITLE

  // ========================================
  // Управление черновиком
  // ========================================

  function clearDraft(): void {
    setAttached([])
    setDraft({
      content: '',
      documentIds: [],
    })
  }

  function handleContentChange(
    content: string,
  ): void {
    setDraft((current) => ({
      ...current,
      content,
    }))
  }

  function handleSelectPrompt(
    prompt: string,
  ): void {
    if (isBusy) {
      return
    }

    setPageError(null)

    handleContentChange(prompt)
  }

  // ========================================
  // Создание нового диалога
  // ========================================

  async function handleNewChat():
    Promise<void> {
    if (
      actionRef.current ||
      isCreatingSession ||
      isSendingMessage
    ) {
      return
    }

    actionRef.current = true

    setIsSubmitting(true)
    setPageError(null)

    try {
      const session =
        await createSession()

      if (!mountedRef.current) {
        return
      }

      clearDraft()

      navigate(`/chat/${session.id}`)

      if (window.innerWidth < 1024) {
        setIsHistoryOpen(false)
      }
    } catch (error) {
      if (mountedRef.current) {
        setPageError(
          error instanceof Error
            ? error.message
            : 'Не удалось создать диалог.',
        )
      }
    } finally {
      actionRef.current = false

      if (mountedRef.current) {
        setIsSubmitting(false)
      }
    }
  }

  // ========================================
  // Переключение диалогов
  // ========================================

  function handleSelectSession(
    nextSessionId: string,
  ): void {
    if (isCreatingSession) {
      return
    }

    if (!getSession(nextSessionId)) {
      return
    }

    if (nextSessionId !== sessionId) {
      clearDraft()
      setPageError(null)

      navigate(`/chat/${nextSessionId}`)
    }

    if (window.innerWidth < 1024) {
      setIsHistoryOpen(false)
    }
  }

  // ========================================
  // Отправка сообщения
  // ========================================

  async function handleSubmit():
    Promise<void> {
    if (
      actionRef.current ||
      isBusy ||
      !draft.content.trim() ||
      draft.content.length >
        CHAT_MAX_MESSAGE_LENGTH ||
      draft.documentIds.length >
        CHAT_MAX_DOCUMENTS
    ) {
      return
    }

    actionRef.current = true

    setIsSubmitting(true)
    setPageError(null)

    const request =
      createSendMessageRequest(draft)

    try {
      let targetSessionId =
        activeSession?.session.id

      // Если диалог ещё не создан,
      // создаём его автоматически.

      if (!targetSessionId) {
        const session =
          await createSession()

        if (!mountedRef.current) {
          return
        }

        targetSessionId = session.id

        navigate(`/chat/${session.id}`)
      }

      // ChatProvider добавляет сообщение
      // и отправляет запрос.

      const sending = sendMessage(
        targetSessionId,
        request,
      )

      clearDraft()

      await sending

    } catch (error) {
      if (mountedRef.current) {
        setPageError(
          error instanceof Error
            ? error.message
            : 'Не удалось отправить сообщение.',
        )

        setDraft({
          content: request.content,
          documentIds: [
            ...(request.document_ids ?? []),
          ],
        })
      }
    } finally {
      actionRef.current = false

      if (mountedRef.current) {
        setIsSubmitting(false)
      }
    }
  }

  // ========================================
  // Повторная отправка
  // ========================================

  async function handleRetry(
    clientMessageId: string,
  ): Promise<void> {
    if (
      !activeSession ||
      isBusy ||
      actionRef.current
    ) {
      return
    }

    actionRef.current = true

    setIsSubmitting(true)
    setPageError(null)

    try {
      await retryMessage(
        activeSession.session.id,
        clientMessageId,
      )
    } catch (error) {
      if (mountedRef.current) {
        setPageError(
          error instanceof Error
            ? error.message
            : 'Не удалось повторить отправку.',
        )
      }
    } finally {
      actionRef.current = false

      if (mountedRef.current) {
        setIsSubmitting(false)
      }
    }
  }

  // ========================================
  // Проверка доступности диалога
  // ========================================

  if (!api && sessionId && !activeSession) {
    return (
      <Navigate
        to="/chat"
        replace
      />
    )
  }

  // ========================================
  // Интерфейс
  // ========================================

  return (
    <div className="flex h-full min-h-0 min-w-0 flex-col">

      <ChatToolbar
        title={title}
        isHistoryOpen={isHistoryOpen}
        isCreatingSession={
          isCreatingSession || isSubmitting
        }
        onToggleHistory={() =>
          setIsHistoryOpen(
            (current) => !current,
          )
        }
        onNewChat={() => {
          void handleNewChat()
        }}
      />

      <div className="relative flex min-h-0 min-w-0 flex-1 overflow-hidden">

        {/* История диалогов */}

        {isHistoryOpen && (
          <>
            <button
              type="button"
              aria-label="Закрыть историю диалогов"
              onClick={() =>
                setIsHistoryOpen(false)
              }
              className="absolute inset-0 z-20 bg-black/50 lg:hidden"
            />

            <div className="absolute inset-y-0 left-0 z-30 w-64 max-w-[85%] shrink-0 lg:static lg:z-auto lg:w-64">
              <ChatSessionList
                sessions={sessions}
                activeSessionId={sessionId}
                isCreatingSession={
                  isCreatingSession ||
                  isSubmitting
                }
                onSelectSession={
                  handleSelectSession
                }
                onNewChat={() => {
                  void handleNewChat()
                }}
              />
            </div>
          </>
        )}

        {/* Основная область чата */}

        <main className="flex min-h-0 min-w-0 flex-1 flex-col">

          {/* Ошибки страницы */}

          {pageError && (
            <div
              role="alert"
              className="mx-4 mt-3 flex shrink-0 items-start gap-3 rounded-lg border border-red-400/25 bg-red-400/5 p-3"
            >
              <AlertCircle className="mt-0.5 size-4 shrink-0 text-red-400" />

              <p className="min-w-0 flex-1 wrap-break-word text-sm text-red-400">
                {pageError}
              </p>

              <button
                type="button"
                aria-label="Закрыть сообщение об ошибке"
                onClick={() =>
                  setPageError(null)
                }
                className="shrink-0 text-muted-foreground hover:text-foreground"
              >
                <X className="size-4" />
              </button>
            </div>
          )}

          {historyError && <div role="alert" className="p-3 text-sm text-destructive">
            {historyError} <button className="underline" onClick={() => sessionId && void loadHistory(sessionId, activeSession?.next ?? 0)}>Повторить</button>
          </div>}
          {activeSession?.next && !historyError && (
            <button className="p-2 text-sm text-primary" disabled={historyBusy || isBusy}
              onClick={() => void loadHistory(activeSession.session.id, activeSession.next ?? 0)}>
              {historyBusy ? 'Загрузка…' : 'Показать предыдущие сообщения'}
            </button>
          )}
          {waiting ? <div className="flex-1 p-6 text-sm text-muted-foreground">
            {historyError ? 'Выберите другой диалог или повторите загрузку.' : 'Загрузка истории…'}
          </div> : (<>

          {activeSession &&
          activeSession.turns.length > 0 ? (
            <ChatMessageList
              key={activeSession.session.id}
              turns={activeSession.turns}
              isSendingMessage={isBusy}
              onRetry={(clientMessageId) => {
                void handleRetry(
                  clientMessageId,
                )
              }}
            />
          ) : (
            <div className="min-h-0 flex-1 overflow-y-auto">
              <ChatEmptyState
                disabled={isBusy}
                onSelectPrompt={
                  handleSelectPrompt
                }
              />
            </div>
          )}

          </>)}
          {cooldown > 0 && <p role="status" className="text-center text-sm text-warning">Отправка доступна через {cooldown} с.</p>}
          {picker && <ChatDocuments selected={attached} onClose={() => setPicker(false)} onSave={rows => {
            setAttached(rows)
            setDraft(old => ({ ...old, documentIds: rows.map(d => d.id) }))
            setPicker(false)
          }} />}
          {attached.length > 0 && <div className="mx-auto flex max-w-3xl flex-wrap gap-2 px-4">
            {attached.map(doc => <button key={doc.id} disabled={isBusy} title={doc.name}
              aria-label={'Открепить ' + doc.name} className="max-w-48 truncate rounded-lg border bg-card px-2 py-1 text-xs"
              onClick={() => {
                setAttached(old => old.filter(d => d.id !== doc.id))
                setDraft(old => ({ ...old, documentIds: old.documentIds.filter(id => id !== doc.id) }))
              }}>× {doc.name}</button>)}
          </div>}

          <ChatComposer
            onOpenDocuments={api ? () => setPicker(true) : undefined}
            draft={draft}
            onContentChange={
              handleContentChange
            }
            onSubmit={() => {
              void handleSubmit()
            }}
            isSending={isSendingMessage}
            disabled={isBusy}
          />

        </main>

      </div>

    </div>
  )
}
