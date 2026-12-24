
import { Card } from '@/components/ui/card'
import type { mockSeverity } from '../dashboard.mock'

const formatter = new Intl.NumberFormat('ru-RU')

export function SeverityChart({ data, demo = false }: { data: typeof mockSeverity; demo?: boolean }) {
  const total = data.reduce((sum,row)=>sum+row.value,0)
  return (
    <Card className="min-w-0 gap-0 rounded-xl bg-card p-5 shadow-none">
      <h2 className="text-lg font-semibold">
        Уровни угроз
      </h2>

      <p className="mt-1 text-sm text-muted-foreground">
        {demo ? 'Распределение по критичности' : 'Критичность событий безопасности'}
      </p>

      <div className="mt-8 flex flex-1 flex-col justify-center gap-7">
        {data.map((item) => {
          const percentage =
            (item.value / (total || 1)) * 100

          return (
            <div key={item.severity}>
              <div className="mb-3 flex items-center justify-between gap-3">
                <div className="flex items-center gap-2">
                  <span
                    className="size-2.5 rounded-full"
                    style={{
                      backgroundColor: item.color,
                    }}
                  />

                  <span className="text-sm font-medium">
                    {item.name}
                  </span>
                </div>

                <span className="text-sm font-semibold tabular-nums">
                  {formatter.format(item.value)}
                </span>
              </div>

              <div
                className="h-2.5 overflow-hidden rounded-full bg-muted"
                role="meter"
                aria-label={item.name}
                aria-valuemin={0}
                aria-valuemax={100}
                aria-valuenow={percentage}
              >
                <div
                  className="h-full rounded-full transition-all duration-500"
                  style={{
                    width: `${percentage}%`,
                    backgroundColor: item.color,
                  }}
                />
              </div>

              <p className="mt-2 text-xs tabular-nums text-muted-foreground">
                {percentage.toLocaleString('ru-RU', {
                  minimumFractionDigits: 2,
                  maximumFractionDigits: 2,
                })}
                {demo ? '% от всех проверок' : '% от всех событий'}
              </p>
            </div>
          )
        })}
      </div>

      <div className="mt-8 border-t border-border pt-4 text-xs leading-relaxed text-muted-foreground">
        Уровни критичности предоставляются системой
        безопасности. Frontend не определяет уровень
        угрозы самостоятельно.
      </div>
    </Card>
  )
}
