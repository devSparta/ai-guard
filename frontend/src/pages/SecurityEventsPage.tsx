import { useAuth } from '@/features/auth/useAuth'
import { useLocation } from 'react-router-dom'
import { useEventData } from '@/features/security-events/useEventData'
import { EventExtraFilters } from '@/features/security-events/components/EventExtraFilters'
import { listEvents,eventStats,extraDefaults,problem,type Extra } from '@/features/security-events/security-events.api'
import { Button } from '@/components/ui/button'
import { useCallback, useState } from 'react'

import { EventStatsCards } from '@/features/security-events/components/EventStatsCards'
import { EventFiltersBar } from '@/features/security-events/components/EventFiltersBar'
import { EventsTable } from '@/features/security-events/components/EventsTable'
import { EventsPagination } from '@/features/security-events/components/EventsPagination'

import { mockSecurityEvents } from '@/features/security-events/security-events.mock'

import {
  defaultEventFilters,
  EVENTS_PAGE_SIZE,
} from '@/features/security-events/security-events.constants'

import { filterSecurityEvents } from '@/features/security-events/security-events.utils'

import type { EventFilters } from '@/features/security-events/security-events.types'

interface JournalState {
  filters:EventFilters
  extra:Extra
  page:number
  owner:string
}

export function SecurityEventsPage() {
  const {user,isDemo} = useAuth()
  const owner = isDemo ? 'demo' : user?.id ?? ''
  const previous = useLocation().state?.journalState as JournalState | undefined
  const initial = previous?.owner === owner ? previous : {
    owner,filters:defaultEventFilters,extra:extraDefaults,page:1,
  }
  const [revision,refresh] = useState(0)
  return <Journal key={owner} initial={initial} revision={revision} refresh={()=>refresh(n=>n+1)}/>
}

function Journal({initial,revision,refresh}:{initial:JournalState;revision:number;refresh:()=>void}) {
  const [state,change] = useState(initial)
  const {filters,extra} = state
  const {isDemo} = useAuth()
  return (
    <div className="space-y-6 p-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-3xl font-semibold tracking-tight">События безопасности</h1>
        {!isDemo && <Button variant="outline" onClick={refresh}>Обновить</Button>}
      </div>
      {isDemo ? <>
        <p className="rounded-lg border border-amber-400/20 bg-amber-400/5 p-4 text-sm text-amber-400">
          Отображаются демонстрационные данные. Backend не подключён.
        </p>
        <EventStatsCards events={mockSecurityEvents}/>
      </> : <Summary key={revision}/>}
      <EventFiltersBar filters={filters}
        onReset={()=>change({...state,filters:defaultEventFilters,extra:extraDefaults,page:1})}
        onChange={filters=>change({...state,filters,page:1})}/>
      {!isDemo && <EventExtraFilters value={extra} onChange={extra=>change({...state,extra,page:1})}/>}
      <Results key={revision} state={state} go={page=>change({...state,page})} refresh={refresh}/>
    </div>
  )
}

function Summary() {
  const {api} = useAuth()
  const load = useCallback((signal:AbortSignal)=>eventStats(api!,signal),[api])
  const result = useEventData(load,!!api)
  if (!result?.data) return <p role="status">Сводка · {result?.error ?? 'Загрузка…'}</p>
  return <section className="space-y-3">
    <p className="text-sm text-muted-foreground">Все события · без фильтров журнала</p>
    <EventStatsCards events={[]} stats={result.data}/>
  </section>
}

function Results({state,go,refresh}:{state:JournalState;go:(page:number)=>void;refresh:()=>void}) {
  const {api,isDemo} = useAuth()
  const {filters,extra,page} = state
  const issue = isDemo ? '' : problem(extra)
  const load = useCallback((signal:AbortSignal)=>listEvents(api!,filters,extra,page,signal),[api,filters,extra,page])
  const result = useEventData(load,!!api && !issue,300)
  if (issue) return <p role="alert" className="text-amber-400">{issue}</p>
  if (!isDemo && !result) return <p role="status">Загрузка событий…</p>
  if (result?.error) return <div role="alert" className="space-x-3 text-red-400">
    <span>{result.error}</span><Button variant="outline" onClick={refresh}>Повторить</Button>
  </div>
  const local = isDemo ? filterSecurityEvents(mockSecurityEvents,filters) : []
  const total = result?.data?.total ?? local.length
  const rows = result?.data?.rows ?? local.slice((page-1)*EVENTS_PAGE_SIZE,page*EVENTS_PAGE_SIZE)
  if (page>1 && !rows.length) return <Button onClick={()=>go(1)}>Страница опустела. Перейти к началу</Button>
  return <>
    <EventsTable events={rows} journalState={state}/>
    <EventsPagination page={page} pageSize={EVENTS_PAGE_SIZE} total={total} onPageChange={go}/>
  </>
}
