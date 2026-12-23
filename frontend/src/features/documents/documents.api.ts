import { ApiError, type createApiClient } from '../../api/client.ts'
import type { CreateDocument, Document } from './documents.types.ts'

type Client = ReturnType<typeof createApiClient>
const batchSize = 50

function invalid(): never {
  throw new ApiError(0, 'INVALID_RESPONSE', 'Некорректный ответ сервера.')
}

export async function listDocuments(api: Client, offset = 0, signal?: AbortSignal) {
  const { items } = await api.request('get', '/documents', {
    query: { offset, limit: batchSize }, signal,
  })
  if (!Array.isArray(items) || items.length > batchSize || items.some(item =>
    !item || typeof item.id !== 'string' || !item.id || typeof item.name !== 'string' ||
    typeof item.created_at !== 'string' || !Number.isFinite(Date.parse(item.created_at))
  )) invalid()
  const next = offset + items.length
  return { items, next: items.length === batchSize && next <= 1_000_000 ? next : null }
}

export function mergeDocuments(previous: Document[], items: Document[]) {
  const byId = new Map(previous.map(item => [item.id, item]))
  for (const item of items) byId.set(item.id, item)
  return [...byId.values()]
}

export async function createDocument(api: Client, body: CreateDocument, signal?: AbortSignal) {
  const result = await api.request('post', '/documents', { body, signal })
  if (typeof result.id !== 'string' || !result.id) invalid()
  return result.id
}

export async function deleteDocument(api: Client, id: string, signal?: AbortSignal) {
  const result = await api.request('delete', '/documents/{document_id}', {
    path: { document_id: id }, signal,
  })
  if (result.ok !== true) invalid()
}

export function documentError(error: unknown, writing = false) {
  const id = error instanceof ApiError && error.requestId ? ' ID запроса: ' + error.requestId : ''
  if (error instanceof ApiError) {
    if (error.status === 403) return 'Недостаточно прав для этой операции.' + id
    if (error.status === 404) return 'Документ недоступен. Обновите список.' + id
    if ([400, 422].includes(error.status)) return 'Проверьте название и содержимое документа.' + id
    if (error.status === 429) return 'Слишком много запросов. Попробуйте позже.' + id
  }
  return (writing
    ? 'Сервер не подтвердил операцию. Обновите список перед повторной попыткой.'
    : 'Не удалось загрузить документы. Проверьте соединение.') + id
}
