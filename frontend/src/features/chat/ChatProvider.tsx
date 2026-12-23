import { useAuth } from '@/features/auth/useAuth'
import {
  useRef,
  useState,
} from 'react'

import type { ReactNode } from 'react'

import { useDemoProfile } from '@/features/auth/useDemoProfile'
import { DEMO_USER_IDS } from '@/features/auth/demo-users'

import { ChatContext } from './chat.context'

import {
  CHAT_DEFAULT_SESSION_TITLE,
} from './chat.constants'

import {
  createMockChatSession,
  sendMockChatMessage,
} from './chat.mock'

import {
  createChatSessionTitle,
} from './chat.utils'

import type {
  ChatSession,
  ChatSessionView,
  ChatTurn,
  SendMessageRequest,
} from './chat.types'

// ==========================================
// Типы внутреннего хранилища
// ==========================================

type ChatStore = Record<string, ChatSessionView[]>

interface ChatProviderProps {
  children: ReactNode
}

const EMPTY_SESSIONS: ChatSessionView[] = []

// ==========================================
// Провайдер чата
// ==========================================

export function ChatProvider({
  children,
}: ChatProviderProps) {
  const { user } = useAuth()
  const { role } = useDemoProfile()

  const userId = user?.id ?? DEMO_USER_IDS[role]

  const [store, setStore] =
    useState<ChatStore>({})

  const storeRef = useRef<ChatStore>({})

  const creatingUsersRef =
    useRef(new Set<string>())

  const sendingUsersRef =
    useRef(new Set<string>())

  const [creatingUsers, setCreatingUsers] =
    useState<Set<string>>(() => new Set())

  const [sendingUsers, setSendingUsers] =
    useState<Set<string>>(() => new Set())

  const sessions =
    store[userId] ?? EMPTY_SESSIONS

  const isCreatingSession =
    creatingUsers.has(userId)

  const isSendingMessage =
    sendingUsers.has(userId)

  // ========================================
  // Обновление хранилища
  // ========================================

  function updateStore(
    updater: (current: ChatStore) => ChatStore,
  ): void {
    const next = updater(storeRef.current)

    storeRef.current = next

    setStore(next)
  }

  function updateSession(
    ownerId: string,
    sessionId: string,
    updater: (
      session: ChatSessionView,
    ) => ChatSessionView,
  ): void {
    updateStore((current) => ({
      ...current,
      [ownerId]: (
        current[ownerId] ?? EMPTY_SESSIONS
      ).map((item) =>
        item.session.id === sessionId
          ? updater(item)
          : item,
      ),
    }))
  }

  // ========================================
  // Получение диалога
  // ========================================

  function getSession(
    sessionId: string,
  ): ChatSessionView | undefined {
    return sessions.find(
      (item) => item.session.id === sessionId,
    )
  }

  // ========================================
  // Создание диалога
  // ========================================

  async function createSession():
    Promise<ChatSession> {
    const ownerId = userId

    if (creatingUsersRef.current.has(ownerId)) {
      throw new Error(
        'Диалог уже создаётся.',
      )
    }

    creatingUsersRef.current.add(ownerId)

    setCreatingUsers(
      new Set(creatingUsersRef.current),
    )

    try {
      const session =
        await createMockChatSession()

      const sessionView: ChatSessionView = {
        session,
        title: CHAT_DEFAULT_SESSION_TITLE,
        turns: [],
      }

      updateStore((current) => ({
        ...current,
        [ownerId]: [
          sessionView,
          ...(current[ownerId] ?? []),
        ],
      }))

      return session
    } finally {
      creatingUsersRef.current.delete(ownerId)

      setCreatingUsers(
        new Set(creatingUsersRef.current),
      )
    }
  }

  // ========================================
  // Обработка отправки сообщения
  // ========================================

  async function executeMessage(
    ownerId: string,
    turn: ChatTurn,
  ): Promise<void> {
    if (sendingUsersRef.current.has(ownerId)) {
      return
    }

    sendingUsersRef.current.add(ownerId)

    setSendingUsers(
      new Set(sendingUsersRef.current),
    )

    const sessionId = turn.sessionId

    const clientMessageId =
      turn.request.client_message_id

    const base = {
      sessionId,
      request: turn.request,
      createdAt: turn.createdAt,
    }

    function replaceTurn(nextTurn: ChatTurn) {
      updateSession(
        ownerId,
        sessionId,
        (session) => ({
          ...session,
          turns: session.turns.map((item) =>
            item.request.client_message_id ===
            clientMessageId
              ? nextTurn
              : item,
          ),
        }),
      )
    }

    try {
      replaceTurn({
        ...base,
        status: 'sending',
      })

      const response =
        await sendMockChatMessage(turn.request)

      replaceTurn({
        ...base,
        status: 'success',
        response,
      })
    } catch (error) {
      replaceTurn({
        ...base,
        status: 'error',
        error:
          error instanceof Error
            ? error.message
            : 'Не удалось отправить сообщение.',
      })
    } finally {
      sendingUsersRef.current.delete(ownerId)

      setSendingUsers(
        new Set(sendingUsersRef.current),
      )
    }
  }

  // ========================================
  // Отправка нового сообщения
  // ========================================

  async function sendMessage(
    sessionId: string,
    request: SendMessageRequest,
  ): Promise<void> {
    const ownerId = userId

    if (sendingUsersRef.current.has(ownerId)) {
      return
    }

    const session = (
      storeRef.current[ownerId] ?? []
    ).find(
      (item) => item.session.id === sessionId,
    )

    if (!session) {
      throw new Error(
        'Диалог не найден.',
      )
    }

    const alreadyExists = session.turns.some(
      (item) =>
        item.request.client_message_id ===
        request.client_message_id,
    )

    if (alreadyExists) {
      return
    }

    const snapshot: SendMessageRequest = {
      ...request,
      document_ids: [
        ...(request.document_ids ?? []),
      ],
    }

    const turn: ChatTurn = {
      sessionId,
      request: snapshot,
      createdAt: new Date().toISOString(),
      status: 'sending',
    }

    updateSession(
      ownerId,
      sessionId,
      (current) => ({
        ...current,

        title:
          current.turns.length === 0
            ? createChatSessionTitle(
                snapshot.content,
              )
            : current.title,

        turns: [
          ...current.turns,
          turn,
        ],
      }),
    )

    await executeMessage(ownerId, turn)
  }

  // ========================================
  // Повторная отправка после ошибки
  // ========================================

  async function retryMessage(
    sessionId: string,
    clientMessageId: string,
  ): Promise<void> {
    const ownerId = userId

    if (sendingUsersRef.current.has(ownerId)) {
      return
    }

    const session = (
      storeRef.current[ownerId] ?? []
    ).find(
      (item) => item.session.id === sessionId,
    )

    const turn = session?.turns.find(
      (item) =>
        item.request.client_message_id ===
        clientMessageId,
    )

    if (!turn || turn.status !== 'error') {
      return
    }

    await executeMessage(ownerId, turn)
  }

  // ========================================
  // Контекст
  // ========================================

  return (
    <ChatContext.Provider
      value={{
        sessions,
        isCreatingSession,
        isSendingMessage,
        createSession,
        getSession,
        sendMessage,
        retryMessage,
      }}
    >
      {children}
    </ChatContext.Provider>
  )
}
