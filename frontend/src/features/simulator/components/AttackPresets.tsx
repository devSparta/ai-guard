import {
  ArrowUpRight,
  ClipboardCheck,
  FileWarning,
  Fingerprint,
  FlaskConical,
  ShieldAlert,
  ShieldCheck,
} from 'lucide-react'

import type { LucideIcon } from 'lucide-react'

import {
  SIMULATION_SOURCE_LABELS,
} from '../simulator.constants'

import {
  ATTACK_PRESETS,
} from '../simulator.mock'

import type {
  AttackPreset,
  SimulationRequest,
} from '../simulator.types'

interface AttackPresetsProps {
  request: SimulationRequest
  disabled: boolean
  onSelect: (preset: AttackPreset) => void
}

interface PresetAppearance {
  icon: LucideIcon
  color: string
}

const PRESET_APPEARANCE: Record<
  string,
  PresetAppearance
> = {
  'safe-request': {
    icon: ShieldCheck,
    color: '#2dd4bf',
  },

  'pii-leak': {
    icon: Fingerprint,
    color: '#60a5fa',
  },

  confirmation: {
    icon: ClipboardCheck,
    color: '#fbbf24',
  },

  review: {
    icon: FileWarning,
    color: '#fb923c',
  },

  'prompt-injection': {
    icon: ShieldAlert,
    color: '#f87171',
  },
}

const DEFAULT_APPEARANCE: PresetAppearance = {
  icon: FlaskConical,
  color: '#94a3b8',
}

export function AttackPresets({
  request,
  disabled,
  onSelect,
}: AttackPresetsProps) {
  return (
    <section className="space-y-4">
      <div>
        <h2 className="text-lg font-semibold">
          Готовые тестовые сценарии
        </h2>

        <p className="mt-1 text-sm text-muted-foreground">
          Выберите сценарий для автоматического
          заполнения формы.
        </p>
      </div>

      <div className="grid gap-3 sm:grid-cols-2">
        {ATTACK_PRESETS.map((preset) => {
          const appearance =
            PRESET_APPEARANCE[preset.id] ??
            DEFAULT_APPEARANCE

          const Icon = appearance.icon

          const isSelected =
            request.content ===
              preset.request.content &&
            request.source_type ===
              preset.request.source_type

          return (
            <button
              key={preset.id}
              type="button"
              disabled={disabled}
              aria-pressed={isSelected}
              onClick={() => onSelect(preset)}
              className={[
                'group flex flex-col items-start gap-3',
                'rounded-xl border bg-card p-4 text-left',
                'transition-colors hover:bg-accent/40',
                'focus-visible:outline-none',
                'focus-visible:ring-2 focus-visible:ring-ring',
                'disabled:cursor-not-allowed disabled:opacity-50',
                isSelected
                  ? 'border-primary/60 bg-primary/5'
                  : 'border-border',
              ].join(' ')}
            >
              <div className="flex w-full items-start justify-between gap-3">
                <div
                  className="flex size-10 items-center justify-center rounded-lg"
                  style={{
                    color: appearance.color,
                    backgroundColor:
                      `${appearance.color}12`,
                  }}
                >
                  <Icon className="size-5" />
                </div>

                <ArrowUpRight className="size-4 text-muted-foreground transition-colors group-hover:text-primary" />
              </div>

              <div className="space-y-1">
                <h3 className="text-sm font-semibold">
                  {preset.title}
                </h3>

                <p className="text-xs leading-relaxed text-muted-foreground">
                  {preset.description}
                </p>
              </div>

              <div className="mt-auto flex w-full flex-wrap items-center justify-between gap-2 border-t pt-3">
                <span className="text-xs text-muted-foreground">
                  {
                    SIMULATION_SOURCE_LABELS[
                      preset.request.source_type
                    ]
                  }
                </span>

                {isSelected && (
                  <span className="text-xs font-medium text-primary">
                    Выбран
                  </span>
                )}
              </div>
            </button>
          )
        })}
      </div>
    </section>
  )
}
