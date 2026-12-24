import { useAuth } from '@/features/auth/useAuth'
import { MAX_CONTENT } from '../simulator.api'
import type { FormEvent } from 'react'

import {
  FlaskConical,
  LoaderCircle,
  Play,
  RotateCcw,
} from 'lucide-react'

import { Button } from '@/components/ui/button'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'

import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'

import {
  SIMULATION_SOURCE_TYPES,
  SIMULATION_SOURCE_LABELS,
  SIMULATION_SOURCE_DESCRIPTIONS,
} from '../simulator.constants'

import type {
  SimulationRequest,
  SimulationSourceType,
} from '../simulator.types'

interface SimulatorFormProps {
  request: SimulationRequest
  isLoading: boolean
  onChange: (request: SimulationRequest) => void
  onSubmit: () => void
  onReset: () => void
}

export function SimulatorForm({
  request,
  isLoading,
  onChange,
  onSubmit,
  onReset,
}: SimulatorFormProps) {
  const { isDemo } = useAuth()
  const length = Array.from(request.content).length
  const tooLong = length > MAX_CONTENT
  const canSubmit = !tooLong &&
    request.content.trim().length > 0 &&
    !isLoading

  function handleSubmit(
    event: FormEvent<HTMLFormElement>,
  ) {
    event.preventDefault()

    if (!canSubmit) {
      return
    }

    onSubmit()
  }

  function handleSourceChange(value: string) {
    if (
      !SIMULATION_SOURCE_TYPES.includes(
        value as SimulationSourceType,
      )
    ) {
      return
    }

    onChange({
      ...request,
      source_type: value as SimulationSourceType,
    })
  }

  return (
    <section className="rounded-xl border bg-card">
      <div className="flex items-start gap-3 border-b p-5">
        <div className="flex size-11 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary">
          <FlaskConical className="size-5" />
        </div>

        <div>
          <h2 className="text-lg font-semibold">
            Параметры тестирования
          </h2>

          <p className="mt-1 text-sm text-muted-foreground">
            Настройте входные данные для проверки
            системой безопасности.
          </p>
        </div>
      </div>

      <form
        onSubmit={handleSubmit}
        className="space-y-6 p-5"
      >
        <div className="space-y-2">
          <Label htmlFor="simulation-source">
            Источник проверяемого текста
          </Label>

          <Select
            value={request.source_type}
            onValueChange={handleSourceChange}
            disabled={isLoading}
          >
            <SelectTrigger
              id="simulation-source"
              className="w-full"
            >
              <SelectValue />
            </SelectTrigger>

            <SelectContent>
              {SIMULATION_SOURCE_TYPES.map(
                (sourceType) => (
                  <SelectItem
                    key={sourceType}
                    value={sourceType}
                  >
                    {SIMULATION_SOURCE_LABELS[sourceType]}
                  </SelectItem>
                ),
              )}
            </SelectContent>
          </Select>

          <p className="text-xs text-muted-foreground">
            {
              SIMULATION_SOURCE_DESCRIPTIONS[
                request.source_type
              ]
            }
          </p>
        </div>

        <div className="space-y-2">
          <div className="flex items-center justify-between gap-3">
            <Label htmlFor="simulation-content">
              Тестовый текст
            </Label>

            <span className="text-xs tabular-nums text-muted-foreground">
              {length.toLocaleString(
                'ru-RU',
              )}{' '}
              / {MAX_CONTENT.toLocaleString('ru-RU')} симв.
            </span>
          </div>

          <Textarea
            id="simulation-content"
            aria-invalid={tooLong}
            aria-describedby="simulation-hint"
            value={request.content}
            onChange={(event) =>
              onChange({
                ...request,
                content: event.target.value,
              })
            }
            placeholder="Введите текст для проверки системой безопасности..."
            disabled={isLoading}
            className="min-h-[220px] resize-y bg-background font-mono text-sm leading-relaxed"
          />

          <p id="simulation-hint" aria-live="polite" className={tooLong ? 'text-xs text-red-400' : 'text-xs text-muted-foreground'}>
            {tooLong ? 'Сократите текст до 16 000 символов.' : isDemo
              ? 'Для демонстрационной проверки используйте готовые тестовые сценарии.'
              : 'Введите свой пример или выберите готовый сценарий.'}
          </p>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 border-t pt-5">
          <Button
            type="button"
            variant="outline"
            onClick={onReset}
            disabled={isLoading}
          >
            <RotateCcw className="size-4" />
            Очистить
          </Button>

          <Button
            type="submit"
            disabled={!canSubmit}
          >
            {isLoading ? (
              <>
                <LoaderCircle className="size-4 animate-spin" />
                Выполняется проверка...
              </>
            ) : (
              <>
                <Play className="size-4" />
                Запустить проверку
              </>
            )}
          </Button>
        </div>
      </form>
    </section>
  )
}
