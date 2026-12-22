import {
  Activity,
  ShieldX,
  Eye,
  ClipboardCheck,
} from 'lucide-react'

import type {
  DemoSecurityEvent,
} from '../security-events.types'

interface EventStatsCardsProps {
  events: DemoSecurityEvent[]
}

export function EventStatsCards({
  events,
}: EventStatsCardsProps) {
  const cards = [
    {
      label: 'Всего событий',
      value: events.length,
      icon: Activity,
      color: 'text-teal-400',
      background: 'bg-teal-400/10',
    },
    {
      label: 'Блокировки',
      value: events.filter(
        (event) => event.security.decision === 'BLOCK',
      ).length,
      icon: ShieldX,
      color: 'text-red-400',
      background: 'bg-red-400/10',
    },
    {
      label: 'На рассмотрении',
      value: events.filter(
        (event) => event.security.decision === 'REVIEW',
      ).length,
      icon: Eye,
      color: 'text-orange-400',
      background: 'bg-orange-400/10',
    },
    {
      label: 'Подтверждения',
      value: events.filter(
        (event) =>
          event.security.decision === 'REQUIRE_CONFIRMATION',
      ).length,
      icon: ClipboardCheck,
      color: 'text-amber-400',
      background: 'bg-amber-400/10',
    },
  ]

  return (
    <div className="grid grid-cols-2 gap-4 xl:grid-cols-4">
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
                className={`flex size-10 shrink-0 items-center justify-center rounded-lg ${card.background} ${card.color}`}
              >
                <Icon className="size-5" />
              </div>
            </div>

            <div className="mt-4 text-3xl font-semibold tabular-nums">
              {card.value.toLocaleString('ru-RU')}
            </div>
          </div>
        )
      })}
    </div>
  )
}