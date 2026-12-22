import type {
  PolicyCategory,
  PolicyDecision,
  PolicyFilters,
} from './policies.types'

export const POLICY_CATEGORY_LABELS: Record<PolicyCategory, string> = {
  PII_LEAK: 'Утечка персональных данных',
  SECRET_LEAK: 'Утечка конфиденциальных данных',
  PROMPT_INJECTION: 'Инъекция промпта',
  INDIRECT_PROMPT_INJECTION: 'Косвенная инъекция промпта',
}

export const POLICY_CATEGORY_DESCRIPTIONS: Record<
  PolicyCategory,
  string
> = {
  PII_LEAK:
    'Контроль передачи персональных данных.',
  SECRET_LEAK:
    'Контроль передачи секретов и конфиденциальной информации.',
  PROMPT_INJECTION:
    'Защита от попыток манипулирования инструкциями AI.',
  INDIRECT_PROMPT_INJECTION:
    'Защита от вредоносных инструкций во внешних данных.',
}

export const POLICY_DECISION_LABELS: Record<PolicyDecision, string> = {
  BLOCK: 'Блокировка',
  REVIEW: 'Рассмотрение',
  REQUIRE_CONFIRMATION: 'Подтверждение',
}

export const DEFAULT_POLICY_FILTERS: PolicyFilters = {
  search: '',
  category: 'ALL',
  decision: 'ALL',
  status: 'ALL',
}
