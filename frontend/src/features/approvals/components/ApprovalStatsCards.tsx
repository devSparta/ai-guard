import {
  Clock,
  ClipboardCheck,
  Eye,
  TimerOff,
} from 'lucide-react'

import type {
  ApprovalStats,
} from '../approvals.types'

interface ApprovalStatsCardsProps {
  stats: ApprovalStats
}

export function ApprovalStatsCards({
  stats,
}: ApprovalStatsCardsProps) {
  const cards = [
    {
      title: 'Ожидают решения',
      value: stats.active,
      description: 'С действующим сроком',
      icon: Clock,
      color: '#2dd4bf',
    },
    {
      title: 'Подтверждение',
      value: stats.confirmation,
      description: 'Требуют решения автора',
      icon: ClipboardCheck,
      color: '#fbbf24',
    },
    {
      title: 'Рассмотрение',
      value: stats.review,
      description: 'Решает аналитик или администратор',
      icon: Eye,
      color: '#fb923c',
    },
    {
      title: 'Просроченные',
      value: stats.expired,
      description: 'Срок действия истёк',
      icon: TimerOff,
      color: '#f87171',
    },
  ]

  return (
    <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
      {cards.map((card) => {
        const Icon = card.icon

        return (
          <section
            key={card.title}
            className="rounded-xl border border-border bg-card p-5"
          >
            <div className="flex items-center justify-between gap-3">
              <p className="text-sm font-medium text-muted-foreground">
                {card.title}
              </p>

              <div
                className="flex size-10 shrink-0 items-center justify-center rounded-lg"
                style={{
                  color: card.color,
                  backgroundColor: `${card.color}15`,
                }}
              >
                <Icon className="size-5" />
              </div>
            </div>

            <p
              className="mt-4 text-3xl font-semibold tabular-nums"
              style={{ color: card.color }}
            >
              {card.value}
            </p>

            <p className="mt-2 text-xs text-muted-foreground">
              {card.description}
            </p>
          </section>
        )
      })}
    </div>
  )
}
