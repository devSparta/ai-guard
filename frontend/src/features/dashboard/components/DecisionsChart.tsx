
import {
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
} from 'recharts'

import { Card } from '@/components/ui/card'
import type { mockDecisions } from '../dashboard.mock'

const formatter = new Intl.NumberFormat('ru-RU')

export function DecisionsChart({ data, demo = false }: { data: typeof mockDecisions; demo?: boolean }) {
  const total = data.reduce((sum,row)=>sum+row.value,0)
  return (
    <Card className="min-w-0 gap-0 rounded-xl bg-card p-5 shadow-none">
      <h2 className="text-lg font-semibold">
        Решения безопасности
      </h2>

      <p className="mt-1 text-sm text-muted-foreground">
        {demo ? 'Распределение результатов проверок' : 'Распределение решений по сообщениям'}
      </p>

      <div className="relative mt-4 h-[220px] w-full">
        <ResponsiveContainer width="100%" height="100%">
          <PieChart>
            <Pie
              data={data}
              dataKey="value"
              nameKey="name"
              cx="50%"
              cy="50%"
              innerRadius={70}
              outerRadius={96}
              startAngle={90}
              endAngle={-270}
              stroke="none"
            >
              {data.map((item) => (
                <Cell
                  key={item.decision}
                  fill={item.color}
                />
              ))}
            </Pie>

            <Tooltip
              contentStyle={{
                backgroundColor: '#111827',
                border: '1px solid #263548',
                borderRadius: '10px',
                fontSize: '13px',
              }}
              itemStyle={{
                color: '#f1f5f9',
              }}
            />
          </PieChart>
        </ResponsiveContainer>

        <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center">
          <span className="text-2xl font-semibold tabular-nums">
            {formatter.format(total)}
          </span>

          <span className="mt-1 text-xs text-muted-foreground">
            {demo ? 'Всего проверок' : 'Всего сообщений'}
          </span>
        </div>
      </div>

      <div className="mt-3 space-y-3">
        {data.map((item) => (
          <div
            key={item.decision}
            className="flex items-center gap-3 text-sm"
          >
            <span
              className="size-2.5 shrink-0 rounded-full"
              style={{ backgroundColor: item.color }}
            />

            <span className="flex-1 text-muted-foreground">
              {item.name}
            </span>

            <span className="font-medium tabular-nums">
              {formatter.format(item.value)}
            </span>

            <span className="w-16 text-right text-xs tabular-nums text-muted-foreground">
              {(
                (item.value / (total || 1)) *
                100
              ).toLocaleString('ru-RU', {
                maximumFractionDigits: 2,
              })}
              %
            </span>
          </div>
        ))}
      </div>
    </Card>
  )
}
