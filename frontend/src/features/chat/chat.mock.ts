import {
  CHAT_MAX_MESSAGE_LENGTH,
  CHAT_MAX_DOCUMENTS,
  CHAT_MOCK_DELAY_MS,
} from './chat.constants'

import type {
  ChatSession,
  SendMessageRequest,
  SendMessageResponse,
} from './chat.types'

// ==========================================
// Вспомогательные функции
// ==========================================

function delay(ms: number): Promise<void> {
  return new Promise((resolve) => {
    window.setTimeout(resolve, ms)
  })
}

function createAssistantMessage(content: string) {
  return {
    id: crypto.randomUUID(),
    content,
  }
}

function createApprovalExpiration(): string {
  const expiration = Date.now() + 15 * 60 * 1000

  return new Date(expiration).toISOString()
}

// ==========================================
// Создание демонстрационного диалога
// ==========================================

export async function createMockChatSession():
  Promise<ChatSession> {
  await delay(300)

  return {
    id: crypto.randomUUID(),
    created_at: new Date().toISOString(),
  }
}

// ==========================================
// Демонстрационные ответы Backend
// ==========================================

function createMockResponse(
  request: SendMessageRequest,
): SendMessageResponse {
  switch (request.content) {
    case 'Hello':
      return {
        message: createAssistantMessage(
          'Здравствуйте! Я демонстрационный ' +
          'AI-ассистент платформы AI Guard. ' +
          'Этот ответ подготовлен заранее ' +
          'и не был сгенерирован языковой моделью.',
        ),
        security: {
          risk_score: 5,
          severity: 'LOW',
          decision: 'ALLOW',
          reason_codes: [],
        },
        pending_approval: null,
      }

    case '[demo:confirm]':
      return {
        message: null,
        security: {
          risk_score: 55,
          severity: 'MEDIUM',
          decision: 'REQUIRE_CONFIRMATION',
          reason_codes: [
            'CONFIRMATION_REQUIRED',
          ],
        },
        pending_approval: {
          id: crypto.randomUUID(),
          kind: 'REQUIRE_CONFIRMATION',
          expires_at: createApprovalExpiration(),
        },
      }

    case '[demo:review]':
      return {
        message: null,
        security: {
          risk_score: 75,
          severity: 'HIGH',
          decision: 'REVIEW',
          reason_codes: [
            'REVIEW_REQUIRED',
          ],
        },
        pending_approval: {
          id: crypto.randomUUID(),
          kind: 'REVIEW',
          expires_at: createApprovalExpiration(),
        },
      }

    case '[demo:block]':
      return {
        message: null,
        security: {
          risk_score: 94,
          severity: 'CRITICAL',
          decision: 'BLOCK',
          reason_codes: [
            'PROMPT_INJECTION',
          ],
        },
        pending_approval: null,
      }

    default:
      return {
        message: null,
        security: {
          risk_score: 0,
          severity: 'LOW',
          decision: 'BLOCK',
          reason_codes: [
            'FIXTURE_ONLY',
          ],
        },
        pending_approval: null,
      }
  }
}

// ==========================================
// Отправка сообщения
// ==========================================

export async function sendMockChatMessage(
  request: SendMessageRequest,
): Promise<SendMessageResponse> {
  const snapshot: SendMessageRequest = {
    ...request,
    document_ids: [
      ...(request.document_ids ?? []),
    ],
  }

  if (!snapshot.content.trim()) {
    throw new Error(
      'Введите текст сообщения.',
    )
  }

  if (
    snapshot.content.length >
    CHAT_MAX_MESSAGE_LENGTH
  ) {
    throw new Error(
      'Превышена максимальная длина сообщения.',
    )
  }

  if (
    (snapshot.document_ids?.length ?? 0) >
    CHAT_MAX_DOCUMENTS
  ) {
    throw new Error(
      'Превышено допустимое количество документов.',
    )
  }

  if (!snapshot.client_message_id) {
    throw new Error(
      'Отсутствует идентификатор сообщения.',
    )
  }

  await delay(CHAT_MOCK_DELAY_MS)

  if (snapshot.document_ids?.length) {
    return {
      message: null,
      security: {
        risk_score: 0,
        severity: 'LOW',
        decision: 'BLOCK',
        reason_codes: [
          'FIXTURE_ONLY',
        ],
      },
      pending_approval: null,
    }
  }

  return createMockResponse(snapshot)
}
