import { simulate, simulationError } from '@/features/simulator/simulator.api'
import { useAuth } from '@/features/auth/useAuth'
import { useEffect, useRef, useState } from 'react'

import {
  FlaskConical,
  Info,
} from 'lucide-react'

import {
  SimulatorForm,
} from '@/features/simulator/components/SimulatorForm'

import {
  AttackPresets,
} from '@/features/simulator/components/AttackPresets'

import {
  SimulationResult,
} from '@/features/simulator/components/SimulationResult'

import {
  SimulationEmptyState,
} from '@/features/simulator/components/SimulationEmptyState'

import {
  SimulationError,
} from '@/features/simulator/components/SimulationError'

import {
  DEFAULT_SIMULATION_REQUEST,
} from '@/features/simulator/simulator.constants'

import {
  runMockSimulation,
} from '@/features/simulator/simulator.mock'

import type {
  AttackPreset,
  SimulationRequest,
  SimulationResult as SimulationResultData,
} from '@/features/simulator/simulator.types'

type SimulationState =
  | {
      status: 'idle'
    }
  | {
      status: 'loading'
    }
  | {
      status: 'success'
      result: SimulationResultData
    }
  | {
      status: 'error'
      message: string
    }

export function SimulatorPage() {
  const { isDemo, user } = useAuth()
  return <Workspace key={isDemo ? 'demo' : user?.id} />
}

function Workspace() {
  const { isDemo, api } = useAuth()
  const controller = useRef<AbortController | null>(null)
  useEffect(() => () => controller.current?.abort(), [])

  const [request, setRequest] =
    useState<SimulationRequest>({
      ...DEFAULT_SIMULATION_REQUEST,
    })

  const [simulation, setSimulation] =
    useState<SimulationState>({
      status: 'idle',
    })


  const isLoading =
    simulation.status === 'loading'

  function handleRequestChange(
    nextRequest: SimulationRequest,
  ) {
    if (controller.current) {
      return
    }

    setRequest(nextRequest)

    setSimulation({
      status: 'idle',
    })
  }

  function handlePresetSelect(
    preset: AttackPreset,
  ) {
    handleRequestChange({
      ...preset.request,
    })
  }

  function handleReset() {
    if (controller.current) {
      return
    }

    setRequest({
      ...DEFAULT_SIMULATION_REQUEST,
    })

    setSimulation({
      status: 'idle',
    })
  }

  async function handleSubmit() {
    if (
      controller.current ||
      !request.content.trim()
    ) {
      return
    }

    const active = new AbortController()
    controller.current = active

    const submittedRequest: SimulationRequest = {
      ...request,
    }

    setSimulation({
      status: 'loading',
    })

    try {
      if (!isDemo && !api) throw new Error('Нет активной сессии')
      const result = api
        ? await simulate(api, submittedRequest, active.signal)
        : await runMockSimulation(submittedRequest)
      if (active.signal.aborted) return

      setSimulation({
        status: 'success',
        result,
      })
    } catch (error: unknown) {
      if (active.signal.aborted) return
      setSimulation({
        status: 'error',
        message: !isDemo ? simulationError(error) :
          error instanceof Error
            ? error.message
            : 'Произошла неизвестная ошибка проверки.',
      })
    } finally {
      controller.current = null
    }
  }

  function renderResult() {
    switch (simulation.status) {
      case 'idle':
        return (
          <SimulationEmptyState
            isLoading={false}
          />
        )

      case 'loading':
        return (
          <SimulationEmptyState
            isLoading
          />
        )

      case 'success':
        return (
          <SimulationResult
            result={simulation.result}
          />
        )

      case 'error':
        return (
          <SimulationError
            message={simulation.message}
            onRetry={handleSubmit}
          />
        )
    }
  }

  return (
    <div className="min-w-0 space-y-6 p-4 sm:p-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-[28px] font-semibold tracking-tight">
            Симулятор атак
          </h1>

          <p className="mt-2 text-sm text-muted-foreground">
            Тестирование механизмов защиты
            корпоративного AI-ассистента.
          </p>
        </div>

        <div className="flex items-center gap-2 rounded-lg border bg-card px-3 py-2 text-sm text-muted-foreground">
          <FlaskConical className="size-4 text-primary" />
          Attack Simulator
        </div>
      </div>

      <div className="flex items-start gap-3 rounded-lg border border-amber-500/20 bg-amber-500/5 p-4">
        <Info className="mt-0.5 size-5 shrink-0 text-amber-400" />

        <div className="space-y-1">
          <p className="text-sm font-medium text-amber-400">
            {isDemo ? 'Демонстрационный режим' : 'Проверка через API без вызова языковой модели'}
          </p>

          <p className="text-xs leading-relaxed text-muted-foreground">
            {isDemo
              ? 'Проверка доступна только для готовых демонстрационных сценариев. Языковая модель не вызывается.'
              : 'При запуске текст и выбранный источник отправляются на сервер AI Guard. Используйте тестовые данные.'}
          </p>
        </div>
      </div>

      <div className="grid items-start gap-6 xl:grid-cols-[minmax(0,1.1fr)_minmax(0,1fr)]">
        <div className="min-w-0 space-y-6">
          <SimulatorForm
            request={request}
            isLoading={isLoading}
            onChange={handleRequestChange}
            onSubmit={handleSubmit}
            onReset={handleReset}
          />

          <AttackPresets
            request={request}
            disabled={isLoading}
            onSelect={handlePresetSelect}
          />
        </div>

        <div className="min-w-0">
          {renderResult()}
        </div>
      </div>

      <div className="flex items-start gap-2 border-t pt-4 text-xs leading-relaxed text-muted-foreground">
        <Info className="mt-0.5 size-4 shrink-0" />

        <p>
          Симулятор предназначен для тестирования
          механизмов безопасности AI Guard.
          Frontend не рассчитывает уровень риска
          и не принимает решения безопасности.
          {isDemo && 'Демонстрационные проверки не создают реальные события или согласования.'}
        </p>
      </div>
    </div>
  )
}
