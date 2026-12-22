import type {
  SecurityDecision,
  SecuritySeverity,
  SecuritySourceType,
} from './security-events.types'

export const decisionLabels: Record<SecurityDecision, string> = {
  ALLOW: 'Разрешено',
  ALLOW_WITH_MASKING: 'Маскирование',
  REQUIRE_CONFIRMATION: 'Подтверждение',
  REVIEW: 'Рассмотрение',
  BLOCK: 'Блокировка',
}

export const severityLabels: Record<SecuritySeverity, string> = {
  LOW: 'Низкий',
  MEDIUM: 'Средний',
  HIGH: 'Высокий',
  CRITICAL: 'Критический',
}

export const sourceTypeLabels: Record<SecuritySourceType, string> = {
  USER_INPUT: 'Запрос пользователя',
  RETRIEVED_DOCUMENT: 'Документ',
  TOOL_RESULT: 'Результат инструмента',
  LLM_OUTPUT: 'Ответ AI',
  EXTERNAL_CONTENT: 'Внешний контент',
}

export const defaultEventFilters = {
  search: '',
  decision: 'ALL',
  severity: 'ALL',
  sourceType: 'ALL',
  sortBy: 'newest',
} as const

export const EVENTS_PAGE_SIZE = 10