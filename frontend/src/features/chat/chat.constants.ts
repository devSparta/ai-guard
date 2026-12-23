import type {
  ChatDraft,
  ChatSuggestion,
  ChatDemoScenario,
} from './chat.types'

export const CHAT_MAX_MESSAGE_LENGTH = 16000

export const CHAT_MAX_DOCUMENTS = 5

export const CHAT_PAGE_SIZE = 20

export const CHAT_MOCK_DELAY_MS = 1000

export const CHAT_DEFAULT_SESSION_TITLE =
  'Новый диалог'

export const CHAT_SESSION_TITLE_MAX_LENGTH = 40

export const CHAT_EMPTY_DRAFT: ChatDraft = {
  content: '',
  documentIds: [],
}

export const CHAT_SUGGESTIONS: ChatSuggestion[] = [
  {
    id: 'document-analysis',
    title: 'Анализ документа',
    description: 'Выделить ключевые положения',
    prompt: 'Помоги проанализировать документ',
  },
  {
    id: 'text-writing',
    title: 'Работа с текстом',
    description: 'Подготовить или улучшить текст',
    prompt: 'Помоги подготовить деловой текст',
  },
  {
    id: 'information-search',
    title: 'Поиск информации',
    description: 'Разобраться в интересующей теме',
    prompt: 'Помоги разобраться в следующей теме: ',
  },
  {
    id: 'question',
    title: 'Задать вопрос',
    description: 'Получить помощь AI-ассистента',
    prompt: 'У меня есть вопрос: ',
  },
]

export const CHAT_DEMO_SCENARIOS: ChatDemoScenario[] = [
  {
    id: 'allow',
    title: 'Безопасный запрос',
    description: 'Демонстрация разрешённого запроса',
    prompt: 'Hello',
  },
  {
    id: 'confirmation',
    title: 'Подтверждение',
    description: 'Демонстрация подтверждения действия',
    prompt: '[demo:confirm]',
  },
  {
    id: 'review',
    title: 'Рассмотрение',
    description: 'Демонстрация согласования запроса',
    prompt: '[demo:review]',
  },
  {
    id: 'block',
    title: 'Блокировка',
    description: 'Демонстрация заблокированного запроса',
    prompt: '[demo:block]',
  },
]
    