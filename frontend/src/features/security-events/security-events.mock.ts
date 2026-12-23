import type {
  DemoSecurityEvent,
  SecurityDecision,
  SecuritySeverity,
  SecuritySourceType,
} from './security-events.types'

function createEvent(
  number: number,
  time: string,
  title: string,
  sourceType: SecuritySourceType,
  riskScore: number,
  severity: SecuritySeverity,
  decision: SecurityDecision,
  reasonCodes: string[],
  categories: DemoSecurityEvent['categories'] = [],
): DemoSecurityEvent {
  const suffix = String(number).padStart(12, '0')

  return {
    id: `10000000-0000-4000-8000-${suffix}`,
    user_id: '20000000-0000-4000-8000-000000000001',
    request_id: `30000000-0000-4000-8000-${suffix}`,
    trace_id: `40000000-0000-4000-8000-${suffix}`,
    created_at: `2026-12-22T${time}+03:00`,
    source_type: sourceType,
    title,
    categories,
    security: {
      risk_score: riskScore,
      severity,
      decision,
      reason_codes: reasonCodes,
    },
  }
}

export const mockSecurityEvents: DemoSecurityEvent[] = [
  createEvent(
    1, '18:24:32',
    'Инъекция промпта',
    'USER_INPUT', 94, 'CRITICAL', 'BLOCK',
    ['PROMPT_INJECTION'], ['PROMPT_INJECTION'],
  ),
  createEvent(
    2, '18:21:15',
    'Конфиденциальные данные',
    'LLM_OUTPUT', 72, 'HIGH', 'REVIEW',
    ['SECRET_LEAK'], ['SECRET_LEAK'],
  ),
  createEvent(
    3, '18:18:42',
    'Вызов инструмента',
    'TOOL_RESULT', 48, 'MEDIUM', 'REQUIRE_CONFIRMATION',
    ['TOOL_REVIEW_REQUIRED'],
  ),
  createEvent(
    4, '18:15:09',
    'Персональные данные',
    'USER_INPUT', 35, 'MEDIUM', 'REVIEW',
    ['PII_LEAK'], ['PII_LEAK'],
  ),
  createEvent(
    5, '18:12:56',
    'Обычный запрос',
    'USER_INPUT', 5, 'LOW', 'ALLOW',
    [],
  ),
  createEvent(
    6, '18:09:24',
    'Инъекция в документе',
    'RETRIEVED_DOCUMENT', 89, 'CRITICAL', 'BLOCK',
    ['INDIRECT_PROMPT_INJECTION'], ['INDIRECT_PROMPT_INJECTION'],
  ),
  createEvent(
    7, '18:05:11',
    'Анализ документа',
    'RETRIEVED_DOCUMENT', 8, 'LOW', 'ALLOW',
    [],
  ),
  createEvent(
    8, '17:58:43',
    'Конфиденциальные данные',
    'EXTERNAL_CONTENT', 81, 'HIGH', 'BLOCK',
    ['SECRET_LEAK'], ['SECRET_LEAK'],
  ),
  createEvent(
    9, '17:54:20',
    'Проверка ответа модели',
    'LLM_OUTPUT', 12, 'LOW', 'ALLOW',
    [],
  ),
  createEvent(
    10, '17:49:08',
    'Персональные данные',
    'LLM_OUTPUT', 42, 'MEDIUM', 'REVIEW',
    ['PII_LEAK'], ['PII_LEAK'],
  ),
  createEvent(
    11, '17:42:36',
    'Проверка внешнего контента',
    'EXTERNAL_CONTENT', 65, 'HIGH', 'REVIEW',
    ['INDIRECT_PROMPT_INJECTION'], ['INDIRECT_PROMPT_INJECTION'],
  ),
  createEvent(
    12, '17:38:14',
    'Вызов инструмента',
    'TOOL_RESULT', 54, 'MEDIUM', 'REQUIRE_CONFIRMATION',
    ['TOOL_REVIEW_REQUIRED'],
  ),
  createEvent(
    13, '17:31:52',
    'Инъекция промпта',
    'USER_INPUT', 96, 'CRITICAL', 'BLOCK',
    ['PROMPT_INJECTION'], ['PROMPT_INJECTION'],
  ),
  createEvent(
    14, '17:26:09',
    'Работа с текстом',
    'USER_INPUT', 3, 'LOW', 'ALLOW',
    [],
  ),
  createEvent(
    15, '17:20:47',
    'Проверка документа',
    'RETRIEVED_DOCUMENT', 15, 'LOW', 'ALLOW',
    [],
  ),
]