import { resume, type Details } from '../approvals/approvals.api'
import { useCallback, useEffect } from 'react'
import { useMatch } from 'react-router-dom'
import { ApiError } from '@/api/client'
import { getChats, historyPage, newChat, prependHistory, submitChat, chatError } from './chat.api'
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
  const { user, api } = useAuth()
  const { role } = useDemoProfile()

  const userId = user?.id ?? DEMO_USER_IDS[role]

  const [store, setStore] =
    useState<ChatStore>({})

  const storeRef = useRef<ChatStore>({})

  const running = useRef(new Map<string, Promise<void>>())
  const resumeApproval = useCallback((a: Details) => {
    if (!api || a.user_id !== userId) return Promise.reject(new Error('Нет доступа'))
    const previous = running.current.get(a.id)
    if (previous) return previous
    const job = resume(api, a, userId).then(response => {
      const all = storeRef.current[userId] ?? []
      const view = all.find(v => v.session.id === a.session_id)
      const turns = view?.turns ?? []
      const match = turns.find(t => t.request.client_message_id === a.client_message_id)
      const updated: ChatTurn = {
        sessionId: a.session_id, status: 'success', response,
        createdAt: match?.createdAt ?? new Date().toISOString(),
        request: match?.request ?? {client_message_id:a.client_message_id,content:'Согласованный запрос'},
      }
      const next: ChatSessionView = {
        ...view,
        title: view?.title ?? CHAT_DEFAULT_SESSION_TITLE,
        session: view?.session ?? {id:a.session_id,created_at:updated.createdAt},
        turns: match ? turns.map(t => t === match ? updated : t) : [...turns, updated],
      }
      storeRef.current = {...storeRef.current,[userId]:view
        ? all.map(v => v === view ? next : v) : [next,...all]}
      setStore(storeRef.current)
    }).finally(() => running.current.delete(a.id))
    running.current.set(a.id, job)
    return job
  }, [api,userId])

  const creatingUsersRef =
    useRef(new Set<string>())

  const sendingUsersRef =
    useRef(new Set<string>())

  const [creatingUsers, setCreatingUsers] =
    useState<Set<string>>(() => new Set())

  const [sendingUsers, setSendingUsers] =
    useState<Set<string>>(() => new Set())

  const [listError, setListError] = useState('')
  const [listBusy, setListBusy] = useState(false)
  const [nextList, setNextList] = useState<number | null>(0)
  const [historyError, setHistoryError] = useState('')
  const [historyBusy, setHistoryBusy] = useState(false)
  const [retryAt, setRetryAt] = useState(0)
  const [cooldown, setCooldown] = useState(0)
  const listRef = useRef<AbortController | null>(null)
  const historyRef = useRef<AbortController | null>(null)
  const route = useMatch('/chat/:sessionId')
  const selectedId = route?.params.sessionId
  const inChat = !!useMatch('/chat/*')

  useEffect(() => {
    if (!retryAt) return
    const tick = () => {
      const seconds = Math.max(0, Math.ceil((retryAt - Date.now()) / 1000))
      setCooldown(seconds)
      if (!seconds) clearInterval(timer)
    }
    const timer = setInterval(tick, 500)
    return () => clearInterval(timer)
  }, [retryAt])

  const loadList = useCallback(async (offset: number) => {
    if (!api) return
    listRef.current?.abort()
    const c = new AbortController()
    listRef.current = c
    setListBusy(true)
    setListError('')
    try {
      const { rows, next } = await getChats(api, offset, c.signal)
      if (c.signal.aborted) return
      const old = storeRef.current[userId] ?? []
      const ids = new Set(old.map(v => v.session.id))
      const added = rows.filter(v => !ids.has(v.session.id))
      storeRef.current = { ...storeRef.current, [userId]: [...old, ...added] }
      setStore(storeRef.current)
      setNextList(next)
    } catch (e) {
      if (!c.signal.aborted) setListError(chatError(e))
    } finally {
      if (!c.signal.aborted) setListBusy(false)
    }
  }, [api, userId])

  useEffect(() => {
    if (!api || !inChat) return
    const timer = setTimeout(() => void loadList(0), 0)
    return () => { clearTimeout(timer); listRef.current?.abort() }
  }, [api, inChat, loadList])

  const loadHistory = useCallback(async (id: string, offset: number) => {
    if (!api) return
    historyRef.current?.abort()
    const c = new AbortController()
    historyRef.current = c
    setHistoryBusy(true)
    setHistoryError('')
    try {
      const { rows, next } = await historyPage(api, id, offset, c.signal)
      if (c.signal.aborted) return
      const all = storeRef.current[userId] ?? []
      const old = all.find(v => v.session.id === id)
      const current = (old?.turns ?? []).map(turn => {
        if (turn.request.content !== 'Согласованный запрос' || turn.status !== 'success') return turn
        const original = rows.find(row => row.request.client_message_id === turn.request.client_message_id)
        return original ? {...turn, request:original.request, createdAt:original.createdAt} : turn
      })
      const turns = prependHistory(rows, current)
      const view: ChatSessionView = {
        session: old?.session ?? { id, created_at: rows[0]?.createdAt ?? '' },
        title: old?.title ?? 'Диалог · ' + id.slice(-8),
        turns, loaded: true, next,
      }
      storeRef.current = { ...storeRef.current, [userId]: old
        ? all.map(v => v.session.id === id ? view : v) : [view, ...all] }
      setStore(storeRef.current)
    } catch (e) {
      if (!c.signal.aborted) setHistoryError(chatError(e))
    } finally {
      if (!c.signal.aborted) setHistoryBusy(false)
    }
  }, [api, userId])

  useEffect(() => {
    const timer = setTimeout(() => {
      setHistoryError('')
      setHistoryBusy(false)
      if (api && selectedId && !storeRef.current[userId]?.find(v => v.session.id === selectedId)?.loaded) {
        void loadHistory(selectedId, 0)
      }
    }, 0)
    return () => { clearTimeout(timer); historyRef.current?.abort() }
  }, [api, selectedId, loadHistory, userId])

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
        api ? await newChat(api) : await createMockChatSession()

      const sessionView: ChatSessionView = {
        session,
        title: CHAT_DEFAULT_SESSION_TITLE,
        loaded: true,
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
    } catch (error) {
      if (api) throw new Error(chatError(error), { cause: error })
      throw error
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
        api ? await submitChat(api, sessionId, turn.request) : await sendMockChatMessage(turn.request)

      updateSession(ownerId, sessionId, current => ({
        ...current, next: current.next ? current.next + 1 : current.next,
      }))
      replaceTurn({
        ...base,
        status: 'success',
        response,
      })
    } catch (error) {
      if (error instanceof ApiError && error.status === 429 && error.retryAfterSeconds) {
        setRetryAt(Date.now() + error.retryAfterSeconds * 1000)
        setCooldown(error.retryAfterSeconds)
      }
      replaceTurn({
        ...base,
        status: 'error',
        error: api ? chatError(error) :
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
        resumeApproval, listError, listBusy, nextList, loadList,
        historyError, historyBusy, loadHistory, cooldown,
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
