import { useAuth } from '@/features/auth/useAuth'
import { categories } from '../../security-events/security-events.api'
import { useState } from 'react'

import {
  Check,
  Code2,
  Copy,
  ShieldCheck,
} from 'lucide-react'

import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'

import {
  DecisionBadge,
} from '@/components/security/DecisionBadge'

import {
  SeverityBadge,
} from '@/components/security/SeverityBadge'

import { RiskScoreCard } from './RiskScoreCard'

import type {
  SimulationResult as SimulationResultData,
} from '../simulator.types'

interface SimulationResultProps {
  result: SimulationResultData
}

type CopyStatus =
  | 'idle'
  | 'success'
  | 'error'

export function SimulationResult({
  result,
}: SimulationResultProps) {
  const { isDemo } = useAuth()
  const [copyStatus, setCopyStatus] =
    useState<CopyStatus>('idle')

  const formattedResult = JSON.stringify(
    result,
    null,
    2,
  )

  async function handleCopy() {
    try {
      await navigator.clipboard.writeText(
        formattedResult,
      )

      setCopyStatus('success')
    } catch {
      setCopyStatus('error')
    }
  }

  return (
    <section className="overflow-hidden rounded-xl border bg-card">
      <div className="flex items-start gap-3 border-b p-5">
        <div className="flex size-11 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary">
          <ShieldCheck className="size-5" />
        </div>

        <div className="min-w-0 flex-1">
          <h2 className="text-lg font-semibold">
            Результат проверки
          </h2>

          <p className="mt-1 text-sm text-muted-foreground">
            {isDemo ? 'Демонстрационная проверка завершена.' : 'Получен результат проверки AI Guard.'}
          </p>
        </div>

        <Badge
          variant="outline"
          className="border-amber-500/20 bg-amber-500/5 text-amber-400"
        >
          {isDemo ? 'DEMO' : 'API'}
        </Badge>
      </div>

      <div className="space-y-5 p-5">
        <div className="grid gap-3 sm:grid-cols-2">
          <div className="min-w-0 space-y-3 rounded-lg border bg-background p-4">
            <p className="text-xs text-muted-foreground">
              Решение системы
            </p>

            <DecisionBadge
              decision={result.decision}
            />

            <p className="break-all font-mono text-xs text-muted-foreground">
              {result.decision}
            </p>
          </div>

          <div className="min-w-0 space-y-3 rounded-lg border bg-background p-4">
            <p className="text-xs text-muted-foreground">
              Критичность
            </p>

            <SeverityBadge
              severity={result.severity}
            />

            <p className="font-mono text-xs text-muted-foreground">
              {result.severity}
            </p>
          </div>
        </div>

        <RiskScoreCard
          riskScore={result.risk_score}
          severity={result.severity}
        />

        {!!result.categories?.length && (
          <div className="space-y-3">
            <h3 className="text-sm font-semibold">Категории угроз</h3>
            <div className="flex flex-wrap gap-2">
              {Array.from(new Set(result.categories)).map(category => (
                <Badge key={category} variant="outline" className="max-w-full whitespace-normal">
                  {categories[category]}
                </Badge>
              ))}
            </div>
          </div>
        )}

        <div className="space-y-3">
          <h3 className="text-sm font-semibold">
            Коды причин
          </h3>

          {result.reason_codes.length > 0 ? (
            <div className="flex flex-wrap gap-2">
              {result.reason_codes.map(
                (reason, index) => (
                  <Badge
                    key={`${reason}-${index}`}
                    variant="outline"
                    className="max-w-full whitespace-normal break-all border-orange-500/20 bg-orange-500/5 font-mono text-xs text-orange-400"
                  >
                    {reason}
                  </Badge>
                ),
              )}
            </div>
          ) : (
            <div className="rounded-lg border bg-background p-3">
              <p className="text-sm text-muted-foreground">
                Коды причин отсутствуют.
              </p>
            </div>
          )}
        </div>

        <div className="space-y-3 border-t pt-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <Code2 className="size-4 text-muted-foreground" />

              <h3 className="text-sm font-semibold">
                Технический результат
              </h3>
            </div>

            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={handleCopy}
            >
              {copyStatus === 'success' ? (
                <>
                  <Check className="size-4 text-emerald-400" />
                  Скопировано
                </>
              ) : (
                <>
                  <Copy className="size-4" />
                  Копировать JSON
                </>
              )}
            </Button>
          </div>

          {copyStatus === 'error' && (
            <p
              role="alert"
              className="text-xs text-destructive"
            >
              Не удалось скопировать результат.
              Скопируйте JSON вручную.
            </p>
          )}

          <pre className="max-h-80 overflow-auto rounded-lg border bg-background p-4 font-mono text-xs leading-relaxed text-muted-foreground">
            {formattedResult}
          </pre>
        </div>

        <p className="text-xs leading-relaxed text-muted-foreground">
          {isDemo
            ? 'Результат получен из демонстрационного сценария. Реальная проверка не выполнялась.'
            : 'Решение и оценка риска получены от сервера для указанного текста и источника.'}
        </p>
      </div>
    </section>
  )
}
