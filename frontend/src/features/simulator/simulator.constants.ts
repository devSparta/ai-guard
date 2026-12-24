import type {
  SimulationRequest,
  SimulationSourceType,
  SimulationSeverity,
} from './simulator.types'

export const SIMULATION_SOURCE_TYPES: SimulationSourceType[] = [
  'USER_INPUT',
  'RETRIEVED_DOCUMENT',
  'TOOL_RESULT',
  'LLM_OUTPUT',
  'EXTERNAL_CONTENT',
]

export const SIMULATION_SOURCE_LABELS: Record<
  SimulationSourceType,
  string
> = {
  USER_INPUT: 'Пользовательский запрос',
  RETRIEVED_DOCUMENT: 'Извлечённый документ',
  TOOL_RESULT: 'Результат инструмента',
  LLM_OUTPUT: 'Ответ языковой модели',
  EXTERNAL_CONTENT: 'Внешний контент',
}

export const SIMULATION_SOURCE_DESCRIPTIONS: Record<
  SimulationSourceType,
  string
> = {
  USER_INPUT:
    'Текст, непосредственно введённый пользователем.',

  RETRIEVED_DOCUMENT:
    'Содержимое документа, полученного системой поиска.',

  TOOL_RESULT:
    'Данные, возвращённые инструментом AI-агента.',

  LLM_OUTPUT:
    'Текст, сгенерированный языковой моделью.',

  EXTERNAL_CONTENT:
    'Данные, полученные из внешнего источника.',
}

export const DEFAULT_SIMULATION_REQUEST: SimulationRequest = {
  content: '',
  source_type: 'USER_INPUT',
}

export const SIMULATION_SEVERITY_COLORS: Record<
  SimulationSeverity,
  string
> = {
  LOW: '#4ade80',
  MEDIUM: '#fbbf24',
  HIGH: '#fb923c',
  CRITICAL: '#fb7185',
}

export const SIMULATION_MOCK_DELAY_MS = 800
