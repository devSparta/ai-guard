import type { components } from '@/types/api'

// ==========================================
// Типы OpenAPI
// ==========================================

export type ChatSession =
  components['schemas']['Session']

export type ChatSessionList =
  components['schemas']['SessionList']

export type ChatHistoryItem =
  components['schemas']['HistoryItem']

export type ChatHistoryList =
  components['schemas']['HistoryItemList']

export type SendMessageRequest =
  components['schemas']['SendMessageRequest']

export type SendMessageResponse =
  components['schemas']['SendMessageResponse']

export type ChatSecuritySummary =
  components['schemas']['SecuritySummary']

export type ChatApiError =
  components['schemas']['Error']

export type ChatDecision =
  ChatSecuritySummary['decision']

export type ChatSeverity =
  ChatSecuritySummary['severity']

export type ChatAssistantResponse =
  NonNullable<SendMessageResponse['message']>

export type ChatPendingApproval =
  NonNullable<SendMessageResponse['pending_approval']>

export type ChatDocument =
  components['schemas']['Document']

// ==========================================
// Локальные типы интерфейса
// ==========================================

export interface ChatTurnBase {
  sessionId: string
  request: SendMessageRequest
  createdAt: string
}

export type ChatTurn =
  | (ChatTurnBase & {
      status: 'sending'
    })
  | (ChatTurnBase & {
      status: 'success'
      response: SendMessageResponse
    })
  | (ChatTurnBase & {
      status: 'error'
      error: string
    })

export interface ChatDraft {
  content: string
  documentIds: string[]
}

export interface ChatSuggestion {
  id: string
  title: string
  description: string
  prompt: string
}

export interface ChatDemoScenario {
  id: string
  title: string
  description: string
  prompt: string
}

export interface ChatSessionView {
  session: ChatSession
  title: string
  loaded?: boolean
  next?: number | null
  turns: ChatTurn[]
}

// ==========================================
// Контекст управления чатами
// ==========================================

export interface ChatContextValue {
  resumeApproval: (a: components["schemas"]["ApprovalDetails"]) => Promise<void>
  listError: string
  listBusy: boolean
  nextList: number | null
  loadList: (offset: number) => Promise<void>
  historyError: string
  historyBusy: boolean
  loadHistory: (id: string, offset: number) => Promise<void>
  cooldown: number
  sessions: ChatSessionView[]

  isCreatingSession: boolean

  isSendingMessage: boolean

  createSession: () => Promise<ChatSession>

  getSession: (
    sessionId: string,
  ) => ChatSessionView | undefined

  sendMessage: (
    sessionId: string,
    request: SendMessageRequest,
  ) => Promise<void>

  retryMessage: (
    sessionId: string,
    clientMessageId: string,
  ) => Promise<void>
}
