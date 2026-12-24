
import {
  Area,
  AreaChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  Legend,
  XAxis,
  YAxis,
} from 'recharts'

import { Card } from '@/components/ui/card'
import type { mockActivity } from '../dashboard.mock'

export function ActivityChart({ data, demo = false }: { data: typeof mockActivity; demo?: boolean }) {
  return (
    <Card className="min-w-0 gap-0 rounded-xl bg-card p-5 shadow-none">
      <h2 className="text-lg font-semibold">
        {demo ? 'Активность проверок' : 'Активность сообщений'}
      </h2>

      <p className="mt-1 text-sm text-muted-foreground">
        {demo ? 'Количество проверок за последние 7 дней' : 'Сообщения и блокировки по времени UTC'}
      </p>

      <div className="mt-6 h-[280px] w-full">
        <ResponsiveContainer width="100%" height="100%">
          <AreaChart
            data={data}
            margin={{
              top: 10,
              right: 15,
              left: 0,
              bottom: 5,
            }}
          >
            <defs>
              <linearGradient
                id="activityGradient"
                x1="0"
                y1="0"
                x2="0"
                y2="1"
              >
                <stop
                  offset="0%"
                  stopColor="#2dd4bf"
                  stopOpacity={0.25}
                />
                <stop
                  offset="100%"
                  stopColor="#2dd4bf"
                  stopOpacity={0}
                />
              </linearGradient>
            </defs>

            <CartesianGrid
              stroke="#263548"
              strokeDasharray="4 4"
              vertical={false}
            />

            <XAxis
              dataKey="day"
              stroke="#94a3b8"
              fontSize={12}
              tickLine={false}
              axisLine={false}
              tickMargin={12}
            />

            <YAxis allowDecimals={false}
              stroke="#94a3b8"
              fontSize={12}
              tickLine={false}
              axisLine={false}
              width={50}
            />

            <Tooltip
              contentStyle={{
                backgroundColor: '#111827',
                border: '1px solid #263548',
                borderRadius: '10px',
                color: '#f1f5f9',
                fontSize: '13px',
              }}
              labelStyle={{
                color: '#94a3b8',
                marginBottom: '8px',
              }}
              cursor={{
                stroke: '#475569',
                strokeDasharray: '4 4',
              }}
            />

            <Legend
              iconType="circle"
              wrapperStyle={{
                fontSize: '12px',
                paddingTop: '16px',
              }}
            />

            <Area
              dot={data.length === 1}
              type="monotone"
              dataKey="total"
              name={demo ? 'Все проверки' : 'Все сообщения'}
              stroke="#2dd4bf"
              strokeWidth={2.5}
              fill="url(#activityGradient)"
              activeDot={{ r: 5 }}
            />

            <Area
              dot={data.length === 1}
              type="monotone"
              dataKey="blocked"
              name="Блокировки"
              stroke="#f87171"
              strokeWidth={2}
              fill="transparent"
              activeDot={{ r: 4 }}
            />
          </AreaChart>
        </ResponsiveContainer>
      </div>
    </Card>
  )
}
