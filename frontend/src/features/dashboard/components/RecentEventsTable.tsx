
import { ArrowRight } from 'lucide-react'
import { Link } from 'react-router-dom'

import { Card } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { DecisionBadge } from '@/components/security/DecisionBadge'
import { SeverityBadge } from '@/components/security/SeverityBadge'

import type { DashboardEvent } from '../dashboard.mock'

interface RecentEventsTableProps {
  utc?: boolean
  events: DashboardEvent[]
}

export function RecentEventsTable({
  events, utc,
}: RecentEventsTableProps) {
  return (
    <Card className="min-w-0 gap-0 rounded-xl bg-card p-0 shadow-none">
      <div className="flex items-center justify-between gap-4 p-5">
        <div>
          <h2 className="text-lg font-semibold">
            Последние события безопасности
          </h2>

          <p className="mt-1 text-sm text-muted-foreground">
            Недавние результаты проверок
          </p>
        </div>

        <Button
          asChild
          variant="outline"
          className="shrink-0 gap-2"
        >
          <Link to="/security/events">
            Все события
            <ArrowRight className="size-4" />
          </Link>
        </Button>
      </div>

      <div className="overflow-x-auto">
        <table className="w-full text-left text-sm">
          <thead className="border-y border-border bg-muted/30">
            <tr className="text-xs text-muted-foreground">
              <th scope="col" className="px-5 py-3 font-medium">
                {utc ? 'Дата и время UTC' : 'Время'}
              </th>

              <th scope="col" className="px-5 py-3 font-medium">
                Событие
              </th>

              <th scope="col" className="px-5 py-3 font-medium">
                Риск
              </th>

              <th scope="col" className="px-5 py-3 font-medium">
                Критичность
              </th>

              <th scope="col" className="px-5 py-3 font-medium">
                Решение
              </th>
            </tr>
          </thead>

          <tbody>
            {events.length===0 && <tr><td colSpan={5} className="p-6 text-center text-muted-foreground">За период нет событий</td></tr>}
            {events.map((event) => (
              <tr
                key={event.id}
                className="border-b border-border transition-colors hover:bg-muted/20"
              >
                <td className="whitespace-nowrap px-5 py-4 tabular-nums text-muted-foreground">
                  {event.time}
                </td>

                <td className="px-5 py-4 font-medium">
                    <Link
                        to={`/security/events/${event.id}`}
                        className="transition-colors hover:text-primary hover:underline"
                    >
                        {event.title}
                    </Link>
                </td>

                <td className="px-5 py-4">
                  <span className="font-semibold tabular-nums">
                    {event.riskScore}
                  </span>

                  <span className="ml-1 text-xs text-muted-foreground">
                    / 100
                  </span>
                </td>

                <td className="px-5 py-4">
                  <SeverityBadge severity={event.severity} />
                </td>

                <td className="px-5 py-4">
                  <DecisionBadge decision={event.decision} />
                </td>
              </tr>
            ))}

            {events.length === 0 && (
              <tr>
                <td
                  colSpan={5}
                  className="px-5 py-12 text-center text-muted-foreground"
                >
                  События отсутствуют
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      <div className="px-5 py-4 text-xs text-muted-foreground">
        Показано событий: {events.length}
      </div>
    </Card>
  )
}
