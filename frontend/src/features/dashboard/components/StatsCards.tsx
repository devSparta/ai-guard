
import {
  Activity,
  ShieldX,
  CheckCircle2,
  Eye,
  ClipboardCheck,
  Percent,
} from 'lucide-react'

import { Card } from '@/components/ui/card'
import type { DashboardStats } from '../dashboard.mock'

interface StatsCardsProps {
  messages?: boolean
  stats: DashboardStats
}

const numberFormatter = new Intl.NumberFormat('ru-RU')

export function StatsCards({ stats, messages }: StatsCardsProps) {
  const blockedRate =
    stats.total > 0
      ? (stats.blocked / stats.total) * 100
      : 0

  const cards = [
    {
      title: messages ? 'Всего сообщений' : 'Всего проверок',
      value: numberFormatter.format(stats.total),
      description: 'Обработано системой',
      icon: Activity,
      color: '#2dd4bf',
    },
    {
      title: 'Заблокировано',
      value: numberFormatter.format(stats.blocked),
      description: 'Решение BLOCK',
      icon: ShieldX,
      color: '#f87171',
    },
    {
      title: 'Разрешено',
      value: numberFormatter.format(stats.allowed),
      description: 'Решение ALLOW',
      icon: CheckCircle2,
      color: '#60a5fa',
    },
    {
      title: 'На рассмотрении',
      value: numberFormatter.format(stats.review),
      description: 'Решение REVIEW',
      icon: Eye,
      color: '#fb923c',
    },
    {
      title: 'Подтверждения',
      value: numberFormatter.format(stats.confirmation),
      description: 'Требуется подтверждение',
      icon: ClipboardCheck,
      color: '#fbbf24',
    },
    {
      title: 'Доля блокировок',
      value: `${blockedRate.toLocaleString('ru-RU', {
        minimumFractionDigits: 2,
        maximumFractionDigits: 2,
      })}%`,
      description: messages ? 'От всех сообщений' : 'От общего числа проверок',
      icon: Percent,
      color: '#f87171',
    },
  ]

  return (
    <div className="grid grid-cols-2 gap-4 xl:grid-cols-3 2xl:grid-cols-6">
      {cards.map((item) => {
        const Icon = item.icon

        return (
          <Card
            key={item.title}
            className="gap-0 rounded-xl border-border bg-card p-5 shadow-none"
          >
            <div className="flex items-center justify-between gap-3">
              <span className="text-sm font-medium text-muted-foreground">
                {item.title}
              </span>

              <div
                className="flex size-10 shrink-0 items-center justify-center rounded-lg"
                style={{
                  color: item.color,
                  backgroundColor: `${item.color}15`,
                }}
              >
                <Icon size={20} strokeWidth={1.8} />
              </div>
            </div>

            <div className="mt-4 text-3xl font-semibold tracking-tight tabular-nums text-foreground">
              {item.value}
            </div>

            <p className="mt-2 text-xs text-muted-foreground">
              {item.description}
            </p>
          </Card>
        )
      })}
    </div>
  )
}
