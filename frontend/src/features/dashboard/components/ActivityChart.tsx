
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
import { mockActivity } from '../dashboard.mock'

export function ActivityChart() {
  return (
    <Card className="min-w-0 gap-0 rounded-xl bg-card p-5 shadow-none">
      <h2 className="text-lg font-semibold">
        Активность проверок
      </h2>

      <p className="mt-1 text-sm text-muted-foreground">
        Количество проверок за последние 7 дней
      </p>

      <div className="mt-6 h-[280px] w-full">
        <ResponsiveContainer width="100%" height="100%">
          <AreaChart
            data={mockActivity}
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

            <YAxis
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
              type="monotone"
              dataKey="total"
              name="Все проверки"
              stroke="#2dd4bf"
              strokeWidth={2.5}
              fill="url(#activityGradient)"
              activeDot={{ r: 5 }}
            />

            <Area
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
