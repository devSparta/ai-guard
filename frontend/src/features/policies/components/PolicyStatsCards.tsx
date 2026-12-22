import { Shield, ShieldCheck, ShieldOff } from 'lucide-react'
import type { Policy } from '../policies.types'

type PolicyStatsCardsProps = {
  policies: Policy[]
}

export function PolicyStatsCards({
  policies,
}: PolicyStatsCardsProps) {
  const enabled = policies.filter(
    (policy) => policy.enabled,
  ).length

  const cards = [
    {
      label: 'Всего политик',
      value: policies.length,
      icon: Shield,
      color: 'text-teal-400',
      background: 'bg-teal-400/10',
    },
    {
      label: 'Активные',
      value: enabled,
      icon: ShieldCheck,
      color: 'text-green-400',
      background: 'bg-green-400/10',
    },
    {
      label: 'Неактивные',
      value: policies.length - enabled,
      icon: ShieldOff,
      color: 'text-slate-400',
      background: 'bg-slate-400/10',
    },
  ]

  return (
    <div className="grid grid-cols-3 gap-4">
      {cards.map((card) => {
        const Icon = card.icon

        return (
          <div
            key={card.label}
            className="rounded-xl border border-border bg-card p-5"
          >
            <div className="flex items-center justify-between gap-3">
              <span className="text-sm font-medium text-muted-foreground">
                {card.label}
              </span>

              <div
                className={`flex size-10 items-center justify-center rounded-lg ${card.background} ${card.color}`}
              >
                <Icon className="size-5" />
              </div>
            </div>

            <div className="mt-4 text-3xl font-semibold tabular-nums">
              {card.value}
            </div>
          </div>
        )
      })}
    </div>
  )
}
