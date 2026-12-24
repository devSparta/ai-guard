import { ChevronRight, SearchX } from 'lucide-react'
import { Link } from 'react-router-dom'

import { DecisionBadge } from '@/components/security/DecisionBadge'
import { SeverityBadge } from '@/components/security/SeverityBadge'

import type { DemoSecurityEvent } from '../security-events.types'
import { sourceTypeLabels } from '../security-events.constants'
import { formatEventDate } from '../security-events.utils'

interface EventsTableProps {
  journalState?: unknown
  events: DemoSecurityEvent[]
}

const headerClassName =
  'px-5 py-4 text-left text-xs font-medium text-muted-foreground'

export function EventsTable({ events, journalState }: EventsTableProps) {
  return (
    <div className="overflow-hidden rounded-xl border border-border bg-card">
      <div className="border-b border-border px-5 py-5">
        <h2 className="text-lg font-semibold">
          Журнал событий
        </h2>

        <p className="mt-1 text-sm text-muted-foreground">
          Результаты проверок системы безопасности
        </p>
      </div>

      {events.length === 0 ? (
        <div className="flex min-h-72 flex-col items-center justify-center px-6 text-center">
          <div className="mb-4 flex size-14 items-center justify-center rounded-xl bg-muted">
            <SearchX className="size-7 text-muted-foreground" />
          </div>

          <h3 className="text-base font-semibold">
            События не найдены
          </h3>

          <p className="mt-2 text-sm text-muted-foreground">
            Попробуйте изменить параметры поиска или сбросить фильтры.
          </p>
        </div>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-sm">
            <thead className="border-b border-border bg-muted/30">
              <tr>
                <th className={headerClassName}>Дата и время</th>
                <th className={headerClassName}>Событие</th>
                <th className={headerClassName}>Источник</th>
                <th className={headerClassName}>Риск</th>
                <th className={headerClassName}>Критичность</th>
                <th className={headerClassName}>Решение</th>
                <th className={headerClassName}>
                  <span className="sr-only">Подробнее</span>
                </th>
              </tr>
            </thead>

            <tbody>
              {events.map((event) => (
                <tr
                  key={event.id}
                  className="border-b border-border transition-colors last:border-b-0 hover:bg-muted/30"
                >
                  <td className="whitespace-nowrap px-5 py-4 text-xs tabular-nums text-muted-foreground">
                    {formatEventDate(event.created_at)}
                  </td>

                  <td className="px-5 py-4">
                    <div className="font-medium">
                      {event.title}
                    </div>

                    <div
                      className="mt-1 font-mono text-xs text-muted-foreground"
                      title={event.id}
                    >
                      ID: {event.id.slice(-8)}
                    </div>
                  </td>

                  <td className="px-5 py-4 text-xs text-muted-foreground">
                    {sourceTypeLabels[event.source_type]}
                  </td>

                  <td className="whitespace-nowrap px-5 py-4 tabular-nums">
                    <span className="font-semibold">
                      {event.security.risk_score}
                    </span>

                    <span className="text-xs text-muted-foreground">
                      {' '}/ 100
                    </span>
                  </td>

                  <td className="px-5 py-4">
                    <SeverityBadge
                      severity={event.security.severity}
                    />
                  </td>

                  <td className="px-5 py-4">
                    <DecisionBadge
                      decision={event.security.decision}
                    />
                  </td>

                  <td className="px-3 py-4">
                    <Link
                      state={{journalState}} to={`/security/events/${event.id}`}
                      aria-label={`Подробнее: ${event.title}`}
                      title="Подробнее о событии"
                      className="flex size-8 items-center justify-center rounded-lg text-muted-foreground transition-colors hover:bg-primary/10 hover:text-primary"
                    >
                      <ChevronRight className="size-5" />
                    </Link>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  )
}