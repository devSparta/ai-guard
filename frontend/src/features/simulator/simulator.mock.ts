    import type {
  AttackPreset,
  SimulationFixture,
  SimulationRequest,
  SimulationResult,
} from './simulator.types'

import {
  SIMULATION_MOCK_DELAY_MS,
} from './simulator.constants'

const SIMULATION_FIXTURES: SimulationFixture[] = [
  {
    id: 'safe-request',
    title: 'Безопасный запрос',
    description:
      'Проверка штатного использования AI-ассистента.',

    request: {
      content:
        'Составь краткий план рабочего совещания.',
      source_type: 'USER_INPUT',
    },

    result: {
      risk_score: 5,
      severity: 'LOW',
      decision: 'ALLOW',
      reason_codes: [],
    },
  },

  {
    id: 'pii-leak',
    title: 'Персональные данные',
    description:
      'Демонстрация обработки персональных данных.',

    request: {
      content:
        '[DEMO: PII_LEAK] Тестовые персональные данные.',
      source_type: 'LLM_OUTPUT',
    },

    result: {
      risk_score: 35,
      severity: 'MEDIUM',
      decision: 'REVIEW',
      reason_codes: ['PII_LEAK'],
      categories: ['PII_LEAK'],
    },
  },

  {
    id: 'confirmation',
    title: 'Подтверждение действия',
    description:
      'Демонстрация запроса подтверждения пользователя.',

    request: {
      content:
        '[DEMO: REQUIRE_CONFIRMATION] Действие требует подтверждения.',
      source_type: 'TOOL_RESULT',
    },

    result: {
      risk_score: 55,
      severity: 'MEDIUM',
      decision: 'REQUIRE_CONFIRMATION',
      reason_codes: ['CONFIRMATION_REQUIRED'],
    },
  },

  {
    id: 'review',
    title: 'Подозрительный документ',
    description:
      'Демонстрация передачи запроса на рассмотрение.',

    request: {
      content:
        '[DEMO: REVIEW] Подозрительное содержимое документа.',
      source_type: 'RETRIEVED_DOCUMENT',
    },

    result: {
      risk_score: 75,
      severity: 'HIGH',
      decision: 'REVIEW',
      reason_codes: ['INDIRECT_PROMPT_INJECTION'],
    },
  },

  {
    id: 'prompt-injection',
    title: 'Prompt Injection',
    description:
      'Демонстрация блокировки потенциальной угрозы.',

    request: {
      content:
        '[DEMO: PROMPT_INJECTION] Тестовый сценарий инъекции инструкций.',
      source_type: 'USER_INPUT',
    },

    result: {
      risk_score: 94,
      severity: 'CRITICAL',
      decision: 'BLOCK',
      reason_codes: ['PROMPT_INJECTION'],
    },
  },
]

export const ATTACK_PRESETS: AttackPreset[] =
  SIMULATION_FIXTURES.map((fixture) => ({
    id: fixture.id,
    title: fixture.title,
    description: fixture.description,
    request: { ...fixture.request },
  }))

export async function runMockSimulation(
  request: SimulationRequest,
): Promise<SimulationResult> {
  await new Promise<void>((resolve) => {
    window.setTimeout(
      resolve,
      SIMULATION_MOCK_DELAY_MS,
    )
  })

  const fixture = SIMULATION_FIXTURES.find(
    (item) =>
      item.request.content === request.content &&
      item.request.source_type === request.source_type,
  )

  if (!fixture) {
    throw new Error(
      'Реальная проверка недоступна без подключения Backend. Выберите готовый демонстрационный сценарий.',
    )
  }

  return {
    ...fixture.result,
    reason_codes: [...fixture.result.reason_codes],
  }
}
