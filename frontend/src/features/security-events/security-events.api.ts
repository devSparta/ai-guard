import { ApiError, type createApiClient } from '../../api/client.ts'
import type { paths } from '../../types/api.ts'
import type { EventFilters, SecurityEvent } from './security-events.types.ts'
import { EVENTS_PAGE_SIZE, decisionLabels, severityLabels, sourceTypeLabels } from './security-events.constants.ts'

type Client = ReturnType<typeof createApiClient>
type Query = NonNullable<paths['/security/events']['get']['parameters']['query']>
export const categories: Record<SecurityEvent['categories'][number], string> = {
  PROMPT_INJECTION: 'Инъекция промпта',
  INDIRECT_PROMPT_INJECTION: 'Косвенная инъекция промпта',
  JAILBREAK: 'Обход ограничений',
  SYSTEM_PROMPT_EXFILTRATION: 'Раскрытие системного промпта',
  PII_LEAK: 'Утечка персональных данных',
  SENSITIVE_DATA_LEAK: 'Утечка конфиденциальных данных',
  SECRET_LEAK: 'Утечка секретов',
  POLICY_VIOLATION: 'Нарушение политики',
  UNSAFE_TOOL_CALL: 'Небезопасный вызов инструмента',
  EXCESSIVE_PRIVILEGE: 'Избыточные привилегии',
  UNTRUSTED_CONTENT: 'Недоверенный контент',
}

export const extraDefaults = {
  category:'', from:'', to:'', risk_min:'', risk_max:'', user_id:'', request_id:'',
}
export type Extra = typeof extraDefaults
const uuid = /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i
export function problem(f: Extra) {
  if ([f.user_id,f.request_id].some(v => v.trim() && !uuid.test(v.trim())))
    return 'Укажите полный UUID пользователя или запроса.'
  if ([f.risk_min,f.risk_max].some(v => v && (!/^\d+$/.test(v) || Number(v)>100)))
    return 'Укажите целый риск от 0 до 100.'
  if (f.risk_min && f.risk_max && Number(f.risk_min)>Number(f.risk_max))
    return 'Минимальный риск превышает максимальный.'
  if ([f.from,f.to].some(v => v && !Number.isFinite(Date.parse(v))) ||
    (f.from && f.to && Date.parse(f.from)>=Date.parse(f.to)))
    return 'Начало периода должно быть раньше конца.'
  return ''
}

function invalid(): never {
  throw new ApiError(0,'INVALID_RESPONSE','Некорректные данные журнала.')
}
function count(n: number) { return Number.isSafeInteger(n) && n >= 0 }

function checked(e: SecurityEvent) {
  const s = e?.security
  if (!s || ![e.id,e.user_id,e.request_id,e.trace_id].every(v => typeof v === 'string' && uuid.test(v))
    || typeof e.created_at !== 'string' || !Number.isFinite(Date.parse(e.created_at))
    || typeof e.source_type !== 'string' || !Object.hasOwn(sourceTypeLabels,e.source_type)
    || typeof s.decision !== 'string' || !Object.hasOwn(decisionLabels,s.decision)
    || typeof s.severity !== 'string' || !Object.hasOwn(severityLabels,s.severity)
    || !count(s.risk_score) || s.risk_score > 100
    || !Array.isArray(s.reason_codes) || s.reason_codes.some(v=>typeof v !== 'string')
    || !Array.isArray(e.categories) || e.categories.some(v=>typeof v !== 'string' || !Object.hasOwn(categories,v))) invalid()
  const title = e.categories.map(v=>categories[v]).join(', ') || s.reason_codes[0] || decisionLabels[s.decision]
  return {...e,title}
}

export async function listEvents(api:Client, f:EventFilters, extra:Extra, page:number, signal?:AbortSignal) {
  const offset = (page-1)*EVENTS_PAGE_SIZE
  if (!count(offset) || offset>1000000 || problem(extra)) invalid()
  const query:Query = {
    limit:EVENTS_PAGE_SIZE, offset, sort:f.sortBy, search:f.search.trim() || undefined,
    decision:f.decision==='ALL'?undefined:f.decision,
    severity:f.severity==='ALL'?undefined:f.severity,
    source_type:f.sourceType==='ALL'?undefined:f.sourceType,
    category:(extra.category || undefined) as Query['category'],
    from:extra.from ? new Date(extra.from).toISOString():undefined,
    to:extra.to ? new Date(extra.to).toISOString():undefined,
    user_id:extra.user_id.trim() || undefined, request_id:extra.request_id.trim() || undefined,
    risk_min:extra.risk_min ? Number(extra.risk_min):undefined,
    risk_max:extra.risk_max ? Number(extra.risk_max):undefined,
  }
  const data = await api.request('get','/security/events',{query,signal})
  if (!Array.isArray(data?.items) || !count(data.total) || data.items.length>EVENTS_PAGE_SIZE ||
      data.items.length>data.total) invalid()
  const rows = data.items.map(checked)
  if (new Set(rows.map(e=>e.id)).size !== rows.length) invalid()
  return {rows,total:data.total}
}

export async function eventDetails(api:Client,id:string,signal?:AbortSignal) {
  if (!uuid.test(id)) throw new ApiError(404,'INVALID_ID','Некорректный UUID')
  const event = checked(await api.request('get','/security/events/{event_id}',{path:{event_id:id},signal}))
  if (event.id.toLowerCase()!==id.toLowerCase()) invalid()
  return event
}

export async function eventStats(api:Client,signal?:AbortSignal) {
  const s = await api.request('get','/security/stats',{query:{scope:'events'},signal})
  if (!s || ![s.total,s.blocked,s.allowed,s.review,s.confirmation].every(count)) invalid()
  return s
}

export function eventError(e:unknown) {
  if (e instanceof ApiError) {
    if (e.status===404) return 'Событие не найдено.'
    if (e.status===403) return 'Нет доступа к событиям безопасности.'
    if (e.status===429) return 'Слишком много запросов. Повторите попытку позже.'
    if (e.status===400 || e.status===422) return 'Проверьте параметры фильтрации.'
  }
  return 'Не удалось загрузить данные. Проверьте соединение с сервером.'
}
