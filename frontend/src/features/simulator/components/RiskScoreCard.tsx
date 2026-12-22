import { Activity } from 'lucide-react'

import {
  SIMULATION_SEVERITY_COLORS,
} from '../simulator.constants'

import type {
  SimulationSeverity,
} from '../simulator.types'

interface RiskScoreCardProps {
  riskScore: number
  severity: SimulationSeverity
}

export function RiskScoreCard({
  riskScore,
  severity,
}: RiskScoreCardProps) {
  const color =
    SIMULATION_SEVERITY_COLORS[severity] ??
    '#94a3b8'

  const isValidScore =
    Number.isFinite(riskScore) &&
    Number.isInteger(riskScore) &&
    riskScore >= 0 &&
    riskScore <= 100

  return (
    <div className="space-y-4 rounded-lg border bg-background p-5">
      <div className="flex items-center justify-between">
        <span className="text-sm text-muted-foreground">
          Оценка риска
        </span>

        <Activity
          className="size-5"
          style={{ color }}
        />
      </div>

      <div className="flex items-baseline gap-2">
        <span
          className="text-4xl font-semibold tabular-nums"
          style={{ color }}
        >
          {isValidScore ? riskScore : '—'}
        </span>

        <span className="text-sm text-muted-foreground">
          / 100
        </span>
      </div>

      {isValidScore ? (
        <>
          <div
            role="progressbar"
            aria-label="Оценка риска"
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={riskScore}
            className="h-2.5 overflow-hidden rounded-full bg-muted"
          >
            <div
              className="h-full rounded-full transition-all duration-500"
              style={{
                width: `${riskScore}%`,
                backgroundColor: color,
              }}
            />
          </div>

          <div className="flex justify-between text-xs tabular-nums text-muted-foreground">
            {[0, 25, 50, 75, 100].map(
              (value) => (
                <span key={value}>
                  {value}
                </span>
              ),
            )}
          </div>
        </>
      ) : (
        <p className="text-xs text-destructive">
          Получено некорректное значение риска.
        </p>
      )}
    </div>
  )
}
