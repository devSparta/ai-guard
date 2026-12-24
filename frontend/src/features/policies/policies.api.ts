import { ApiError, type createApiClient } from '../../api/client.ts'
import { POLICY_CATEGORY_LABELS, POLICY_DECISION_LABELS } from './policies.constants.ts'
import type { CreatePolicy, Policy } from './policies.types.ts'

type Client = ReturnType<typeof createApiClient>

function invalid(): never {
  throw new ApiError(0, 'INVALID_RESPONSE', 'Некорректный ответ сервера политик.')
}

function checked(row: Policy): Policy {
  if (!row || typeof row.id !== 'string' || !row.id.trim() ||
      !Number.isSafeInteger(row.version) || row.version < 0 ||
      typeof row.category !== 'string' || !Object.hasOwn(POLICY_CATEGORY_LABELS,row.category) ||
      typeof row.decision !== 'string' || !Object.hasOwn(POLICY_DECISION_LABELS,row.decision) ||
      typeof row.enabled !== 'boolean') invalid()
  return row
}

export async function listPolicies(api: Client, signal?: AbortSignal) {
  const data = await api.request('get','/policies',{signal})
  if (!Array.isArray(data?.items)) invalid()
  const rows = data.items.map(checked)
  if (new Set(rows.map(row => row.id)).size !== rows.length) invalid()
  return rows
}

export async function savePolicy(api: Client, values: CreatePolicy, current?: Policy) {
  const {category,decision,enabled} = values
  const body = {category,decision,enabled}
  if (!current) return checked(await api.request('post','/policies',{body}))
  const saved = checked(await api.request('put','/policies/{policy_id}',{
    path: {policy_id:current.id}, body: {...body,version:current.version},
  }))
  if (saved.id !== current.id) invalid()
  return saved
}

export function policyError(e: unknown) {
  if (e instanceof ApiError) {
    if (e.status === 403) return 'Недостаточно прав для этой операции.'
    if (e.status === 409) return 'Конфликт изменений. Проверьте актуальные политики перед повторным сохранением.'
    if (e.status === 404) return 'Политика больше недоступна.'
    if (e.status === 400 || e.status === 422) return 'Проверьте выбранную категорию и решение.'
    if (e.status === 429) return 'Слишком много запросов. Повторите попытку позже.'
  }
  return 'Не удалось получить корректный ответ сервера. Обновите список.'
}
