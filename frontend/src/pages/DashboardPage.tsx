import { useAuth } from "@/features/auth/useAuth"
import { ServerDashboard } from "@/features/dashboard/components/ServerDashboard"

import { StatsCards } from '@/features/dashboard/components/StatsCards'
import { ActivityChart } from '@/features/dashboard/components/ActivityChart'
import { DecisionsChart } from '@/features/dashboard/components/DecisionsChart'
import { SeverityChart } from '@/features/dashboard/components/SeverityChart'
import { RecentEventsTable } from '@/features/dashboard/components/RecentEventsTable'

import {
  mockStats,
  mockActivity, mockDecisions, mockSeverity,
  mockRecentEvents,
} from '@/features/dashboard/dashboard.mock'

export function DashboardPage() {
  const {api,isDemo,user} = useAuth()
  if (!isDemo) return api ? <ServerDashboard key={user?.id} api={api}/> : null
  return (
    <div className="h-full overflow-y-auto">
      <div className="mx-auto max-w-[1800px] space-y-6 p-6">
        <div>
          <h1 className="text-3xl font-semibold tracking-tight">
            Обзор безопасности
          </h1>

          <p className="mt-2 text-sm text-muted-foreground">
            Мониторинг активности и решений безопасности
            корпоративных AI-приложений.
          </p>
        </div>

        <div className="flex items-center gap-2 rounded-lg border border-amber-500/20 bg-amber-500/5 px-4 py-3 text-xs text-amber-400">
          <span className="size-2 shrink-0 rounded-full bg-amber-400" />
          Отображаются демонстрационные данные.
          Backend не подключён.
        </div>

        <StatsCards stats={mockStats} />

        <ActivityChart data={mockActivity} demo />

        <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
          <DecisionsChart data={mockDecisions} demo />
          <SeverityChart data={mockSeverity} demo />
        </div>

        <RecentEventsTable events={mockRecentEvents} />
      </div>
    </div>
  )
}
