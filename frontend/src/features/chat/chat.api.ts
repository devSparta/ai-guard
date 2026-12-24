import { ApiError, type createApiClient } from '../../api/client.ts'
import type { ChatSessionView, ChatTurn, SendMessageRequest, SendMessageResponse } from './chat.types.ts'
import { CHAT_PAGE_SIZE, CHAT_MAX_DOCUMENTS, CHAT_MAX_MESSAGE_LENGTH } from './chat.constants.ts'

type Client = ReturnType<typeof createApiClient>
const messages = '/chat/sessions/{session_id}/messages'
function invalid(): never {
  throw new ApiError(0, 'INVALID_RESPONSE', 'Некорректный ответ чата.')
}
function page(size: number, offset: number) {
  return size === CHAT_PAGE_SIZE && offset + size <= 1_000_000 ? offset + size : null
}

export function validate(result: SendMessageResponse) {
  const s = result?.security
  if (!s || !['ALLOW','REQUIRE_CONFIRMATION','REVIEW','BLOCK'].includes(s.decision)
    || !['LOW','MEDIUM','HIGH','CRITICAL'].includes(s.severity)
    || !Number.isInteger(s.risk_score) || s.risk_score < 0 || s.risk_score > 100
    || !Array.isArray(s.reason_codes) || s.reason_codes.some(v => typeof v !== 'string')
    || (result.message != null && typeof result.message.content !== 'string')) invalid()
  const pending = result.pending_approval
  if (pending != null && (!pending.id || typeof pending.id !== 'string' ||
      !['REVIEW','REQUIRE_CONFIRMATION'].includes(pending.kind) ||
      pending.kind !== s.decision || !Number.isFinite(Date.parse(pending.expires_at)))) invalid()
  return result
}

export async function getChats(api: Client, offset: number, signal: AbortSignal) {
  const { items } = await api.request('get','/chat/sessions',{
    query: { limit: CHAT_PAGE_SIZE, offset }, signal,
  })
  if (!Array.isArray(items)) invalid()
  const rows: ChatSessionView[] = items.map(session => {
    if (!session?.id || typeof session.id !== 'string' || !Number.isFinite(Date.parse(session.created_at))) invalid()
    return { session, title: 'Диалог · ' + session.id.slice(-8), turns: [] }
  })
  return { rows, next: page(items.length, offset) }
}

export async function newChat(api: Client) {
  const { id } = await api.request('post','/chat/sessions',{})
  if (!id || typeof id !== 'string') invalid()
  return { id, created_at: new Date().toISOString() }
}

export async function historyPage(api: Client, sessionId: string, offset: number, signal: AbortSignal) {
  const { items } = await api.request('get', messages, {
    path: { session_id: sessionId }, query: { limit: CHAT_PAGE_SIZE, offset }, signal,
  })
  if (!Array.isArray(items)) invalid()
  const rows: ChatTurn[] = items.map(item => {
    if (!item?.client_message_id || typeof item.client_message_id !== 'string' ||
      (item.prompt !== null && typeof item.prompt !== 'string') ||
      !Number.isFinite(Date.parse(item.created_at))) invalid()
    return {
      sessionId, createdAt: item.created_at, status: 'success',
      request: { client_message_id: item.client_message_id, content: item.prompt ?? 'Текст запроса не сохранён' },
      response: validate(item.result),
    }
  })
  return { rows: rows.reverse(), next: page(items.length, offset) }
}

export function prependHistory(rows: ChatTurn[], current: ChatTurn[]) {
  const seen = new Set(current.map(t => t.request.client_message_id))
  return [...rows.filter(t => {
    const id = t.request.client_message_id
    if (seen.has(id)) return false
    seen.add(id)
    return true
  }), ...current]
}

export async function submitChat(api: Client, id: string, body: SendMessageRequest) {
  if (!body.content.trim() || body.content.length > CHAT_MAX_MESSAGE_LENGTH ||
      (body.document_ids?.length ?? 0) > CHAT_MAX_DOCUMENTS) throw new Error('Проверьте сообщение и вложения.')
  return validate(await api.request('post', messages, { path: { session_id: id }, body }))
}

export function chatError(error: unknown) {
  if (!(error instanceof ApiError)) return 'Не удалось выполнить запрос. Проверьте соединение.'
  const id = error.requestId ? ' ID запроса: ' + error.requestId : ''
  switch (error.status) {
    case 403: return 'Доступ запрещён.' + id
    case 404: return 'Диалог или документ недоступен.' + id
    case 409: return 'Состояние запроса изменилось. Проверьте историю диалога.' + id
    case 429: return 'Превышен лимит запросов. Попробуйте позже.' + id
    case 400: case 422: return 'Проверьте текст сообщения и выбранные документы.' + id
    default: return 'Не удалось получить ответ сервера.' + id
  }
}
