import { ApiError, type createApiClient } from '../../api/client.ts'
import { categories } from '../security-events/security-events.api.ts'
import { decisionLabels, severityLabels } from '../security-events/security-events.constants.ts'
import { SIMULATION_SOURCE_TYPES } from './simulator.constants.ts'
import type { SimulationRequest, SimulationResult } from './simulator.types.ts'

export const MAX_CONTENT = 16000

export async function simulate(
  api: ReturnType<typeof createApiClient>,
  { content, source_type }: SimulationRequest,
  signal?: AbortSignal,
): Promise<SimulationResult> {
  if (!content.trim() || Array.from(content).length > MAX_CONTENT ||
      !SIMULATION_SOURCE_TYPES.includes(source_type)) {
    throw new ApiError(400, 'INVALID_INPUT', 'Проверьте текст и источник.')
  }
  const result = await api.request('post', '/simulator/attacks', {
    body: { content, source_type }, signal,
  })
  if (!result || !Number.isInteger(result.risk_score) ||
      result.risk_score < 0 || result.risk_score > 100 ||
      typeof result.decision !== 'string' || !Object.hasOwn(decisionLabels, result.decision) ||
      typeof result.severity !== 'string' || !Object.hasOwn(severityLabels, result.severity) ||
      !Array.isArray(result.reason_codes) || result.reason_codes.some(code => typeof code !== 'string') ||
      (result.categories !== undefined && (!Array.isArray(result.categories) ||
        result.categories.some(key => typeof key !== 'string' || !Object.hasOwn(categories,key))))) {
    throw new ApiError(0,'INVALID_RESPONSE','Некорректный результат проверки.')
  }
  return result
}

export function simulationError(error: unknown) {
  if (!(error instanceof ApiError)) return 'Сервер недоступен. Проверьте соединение.'
  const id = error.requestId ? ' ID запроса: ' + error.requestId : ''
  switch (error.status) {
    case 400: case 422: return 'Проверьте текст и тип источника.' + id
    case 403: return 'Проверка доступна аналитику и администратору.' + id
    case 413: return 'Сократите текст для проверки.' + id
    case 429: return (error.retryAfterSeconds
      ? 'Лимит запросов исчерпан. Повторите через ' + error.retryAfterSeconds + ' с.'
      : 'Лимит запросов исчерпан. Повторите позже.') + id
    default: return 'Не удалось получить корректный результат проверки.' + id
  }
}
