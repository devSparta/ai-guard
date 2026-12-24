import { useMemo, useState, type ReactNode } from 'react'
import { RefreshCw } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { useEventData } from '../../security-events/useEventData'
import { dashboard, period, type Client, type Days } from '../dashboard.api'
import { StatsCards } from './StatsCards'
import { DecisionsChart } from './DecisionsChart'
import { ActivityChart } from './ActivityChart'
import { SeverityChart } from './SeverityChart'
import { RecentEventsTable } from './RecentEventsTable'

function Panel<T>({title,load,children}:{
  title:string
  load:(signal:AbortSignal)=>Promise<T>
  children:(data:T)=>ReactNode
}) {
  const result = useEventData(load,true)
  if (result?.data !== undefined) return children(result.data)
  return <Card className="gap-2 p-5 shadow-none">
    <h2 className="font-semibold">{title}</h2>
    <p role={result?.error?'alert':'status'} className={result?.error?'text-amber-400':'text-muted-foreground'}>
      {result?.error ?? 'Загрузка…'}
    </p>
  </Card>
}

function Empty({title}:{title:string}) {
  return <Card className="gap-2 p-5 shadow-none">
    <h2 className="text-lg font-semibold">{title}</h2>
    <p className="text-sm text-muted-foreground">За выбранный период данных нет.</p>
  </Card>
}

const dates = new Intl.DateTimeFormat('ru-RU',{
  timeZone:'UTC',day:'2-digit',month:'2-digit',year:'numeric',hour:'2-digit',minute:'2-digit',
})

export function ServerDashboard({api}:{api:Client}) {
  const [selection,setSelection] = useState(()=>({days:7 as Days,range:period(7)}))
  const {days,range} = selection
  const data = useMemo(()=>dashboard(api,range),[api,range])
  function select(value:Days) {
    setSelection({days:value,range:period(value)})
  }
  return <div className="h-full overflow-y-auto">
    <div className="mx-auto max-w-[1800px] space-y-6 p-4 md:p-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-3xl font-semibold tracking-tight">Обзор безопасности</h1>
          <p className="mt-2 text-sm text-muted-foreground">
            {dates.format(new Date(range.from))} — {dates.format(new Date(range.to))} UTC
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <select aria-label="Период аналитики" value={days}
            className="h-9 rounded-lg border bg-card px-3 text-sm"
            onChange={e=>select(Number(e.target.value) as Days)}>
            <option value="1">Сегодня</option>
            <option value="7">7 дней</option>
            <option value="30">30 дней</option>
          </select>
          <Button variant="outline" onClick={()=>select(days)}><RefreshCw/>Обновить</Button>
        </div>
      </div>
      <Panel title="Сообщения" load={data.messages}>{stats=><StatsCards stats={stats} messages/>}</Panel>
      <Panel title="Активность сообщений" load={data.activity}>{rows=>rows.some(r=>r.total)
        ? <ActivityChart data={rows}/> : <Empty title="Активность сообщений"/>}</Panel>
      <div className="grid gap-6 lg:grid-cols-2">
        <Panel title="Решения по сообщениям" load={data.decisions}>{rows=>rows.some(r=>r.value)
          ? <DecisionsChart data={rows}/> : <Empty title="Решения по сообщениям"/>}</Panel>
        <Panel title="Критичность событий" load={data.severity}>{rows=>rows.some(r=>r.value)
          ? <SeverityChart data={rows}/> : <Empty title="Критичность событий"/>}</Panel>
      </div>
      <div className="grid gap-6 lg:grid-cols-3">
        <Panel title="События безопасности" load={data.events}>{stats=>
          <Card className="gap-4 p-5 shadow-none">
            <h2 className="text-lg font-semibold">События безопасности</h2>
            <strong className="text-3xl tabular-nums">{stats.total.toLocaleString('ru-RU')}</strong>
            <p className="text-sm text-muted-foreground">Одно сообщение может вызвать несколько событий.</p>
            <dl className="space-y-3 border-t pt-4 text-sm">
              {Object.entries({'Разрешено':stats.allowed,'Подтверждение':stats.confirmation,
                'Рассмотрение':stats.review,'Блокировка':stats.blocked}).map(([label,n])=>
                <div key={label} className="flex justify-between"><dt>{label}</dt><dd>{n.toLocaleString('ru-RU')}</dd></div>)}
            </dl>
          </Card>}
        </Panel>
        <div className="lg:col-span-2">
          <Panel title="Категории угроз" load={data.threats}>{rows=>rows.length?
            <Card className="h-full gap-4 p-5 shadow-none">
              <h2 className="text-lg font-semibold">Категории угроз</h2>
              <p className="text-sm text-muted-foreground">Число событий по категориям. В одном событии может быть несколько категорий.</p>
              {rows.map(row=><div key={row.category}>
                <div className="mb-2 flex justify-between gap-3 text-sm"><span>{row.name}</span>
                  <span className="tabular-nums">{row.value.toLocaleString('ru-RU')}</span></div>
                <div aria-hidden className="h-2 rounded-full bg-muted">
                  <div className="h-full rounded-full bg-primary" style={{width:100*row.value/rows[0].value+'%'}}/>
                </div>
              </div>)}
            </Card>:<Empty title="Категории угроз"/>}</Panel>
        </div>
      </div>
      <Panel title="Последние события" load={data.recent}>{events=><RecentEventsTable utc events={events}/>}</Panel>
    </div>
  </div>
}
