import { ApiError, type createApiClient } from '../../api/client.ts'
import type { components } from '../../types/api.ts'
import { validate } from '../chat/chat.api.ts'
import { canDecideApproval } from './approvals.utils.ts'

type Client = ReturnType<typeof createApiClient>
export type Details = components['schemas']['ApprovalDetails']
type Role = components['schemas']['User']['roles'][number]

function invalid(): never {
  throw new Error('Некорректный ответ сервера согласований.')
}

function check(a: components['schemas']['Approval'] | Details) {
  if (!a || ![a.id,a.user_id,a.request_id].every(v => typeof v === 'string' && v.length)
    || !['REVIEW','REQUIRE_CONFIRMATION'].includes(a.kind)
    || !Array.isArray(a.reason_codes) || a.reason_codes.some(v => typeof v !== 'string')
    || !Number.isFinite(Date.parse(a.expires_at))) invalid()
}

export async function queue(api: Client, signal: AbortSignal) {
  const items = new Map<string, components['schemas']['Approval']>()
  for (let offset = 0; ; offset += 50) {
    const page = await api.request('get','/approvals',{query:{limit:50,offset},signal})
    if (!Array.isArray(page?.items)) invalid()
    const before = items.size
    for (const a of page.items) {
      check(a)
      if (a.status !== 'PENDING') invalid()
      items.set(a.id,a)
    }
    if (page.items.length < 50) return [...items.values()]
    if (items.size === before) invalid()
  }
}

export async function details(api: Client, id: string, signal?: AbortSignal) {
  const a = await api.request('get','/approvals/{approval_id}',{path:{approval_id:id},signal})
  check(a)
  if (a.id !== id || !['PENDING','APPROVED','EXPIRED','REJECTED','USED'].includes(a.status)
    || ![a.session_id,a.client_message_id].every(v => typeof v === 'string' && v.length)
    || typeof a.can_resume !== 'boolean'
    || (a.preview && (typeof a.preview.to !== 'string' || typeof a.preview.subject !== 'string'))) invalid()
  return a
}

export async function decide(api: Client, a: Details, role: Role, user: string, decision: 'APPROVED'|'REJECTED') {
  if (a.status !== 'PENDING' || !canDecideApproval({...a,status:a.status},role,user,Date.now()))
    throw new Error('Недоступная операция')
  const result = await api.request('post','/approvals/{approval_id}/decision',{
    path:{approval_id:a.id}, body:{decision},
  })
  if (result?.ok !== true) invalid()
}

export function allowed(a: Details, user: string) {
  return !!user && a.user_id === user && a.status === 'APPROVED' && a.can_resume === true
}

export async function resume(api: Client, a: Details, user: string) {
  if (!allowed(a,user)) throw new Error('Возобновление недоступно')
  return validate(await api.request('post','/approvals/{approval_id}/resume',{path:{approval_id:a.id}}))
}

export function failure(e: unknown) {
  const status = e instanceof ApiError ? e.status : 0
  if (status === 409) return 'Состояние заявки изменилось. Обновите историю чата.'
  if (status === 403) return 'Недостаточно прав для этой операции.'
  if (status === 404) return 'Заявка недоступна.'
  if (status === 429) return 'Слишком много запросов. Повторите проверку позже.'
  return 'Не удалось подтвердить результат операции. Проверьте статус заявки.'
}
