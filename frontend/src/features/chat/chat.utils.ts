import {
  CHAT_DEFAULT_SESSION_TITLE,
  CHAT_SESSION_TITLE_MAX_LENGTH,
} from './chat.constants'

import type {
  ChatDraft,
  SendMessageRequest,
} from './chat.types'

// ==========================================
// Название диалога
// ==========================================

export function createChatSessionTitle(
  content: string,
): string {
  const normalized = content
    .trim()
    .replace(/\s+/g, ' ')

  if (!normalized) {
    return CHAT_DEFAULT_SESSION_TITLE
  }

  const characters = Array.from(normalized)

  if (
    characters.length <=
    CHAT_SESSION_TITLE_MAX_LENGTH
  ) {
    return normalized
  }

  return (
    characters
      .slice(0, CHAT_SESSION_TITLE_MAX_LENGTH - 1)
      .join('') + '…'
  )
}

// ==========================================
// Формирование запроса
// ==========================================

export function createSendMessageRequest(
  draft: ChatDraft,
): SendMessageRequest {
  return {
    client_message_id: crypto.randomUUID(),
    content: draft.content.trim(),
    document_ids: [...draft.documentIds],
  }
}

// ==========================================
// Форматирование времени сообщения
// ==========================================

export function formatChatMessageTime(
  value: string,
): string {
  const date = new Date(value)

  if (Number.isNaN(date.getTime())) {
    return '—'
  }

  return new Intl.DateTimeFormat('ru-RU', {
    hour: '2-digit',
    minute: '2-digit',
  }).format(date)
}

// ==========================================
// Форматирование даты диалога
// ==========================================

export function formatChatSessionDate(
  value: string,
): string {
  const date = new Date(value)

  if (Number.isNaN(date.getTime())) {
    return '—'
  }

  return new Intl.DateTimeFormat('ru-RU', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  }).format(date)
}
