import type { createApiClient } from '../../api/client.ts'
import { categories, extraDefaults, listEvents } from '../security-events/security-events.api.ts'
import { decisionLabels, defaultEventFilters, severityLabels } from '../security-events/security-events.constants.ts'

export type Client = ReturnType<typeof createApiClient>
export type Days = 1 | 7 | 30
export function period(days: Days, now = new Date()) {
  const start = new Date(now)
  start.setUTCHours(0,0,0,0)
  start.setUTCDate(start.getUTCDate() - days + 1)
  if (+start === +now) now = new Date(+now+1)
  return {
    from: start.toISOString(), to: now.toISOString(),
    bucket: days === 1 ? 'hour' as const : 'day' as const,
  }
}
export type Period = ReturnType<typeof period>

function invalid(): never {
  throw new Error('Некорректные данные аналитики')
}
function count(n:number) {
  return Number.isSafeInteger(n) && n>=0
}
function items<T>(data:{items:T[]}) {
  if (!Array.isArray(data?.items)) invalid()
  return data.items
}

function distribution<K extends string,T extends {value:number}>(rows:T[], labels:Record<K,string>,
  key:(row:T)=>K) {
  const values = new Map<K,number>()
  for (const row of rows) {
    if (!count(row?.value)) invalid()
    const id = key(row)
    if (typeof id !== 'string' || !Object.hasOwn(labels,id) || values.has(id)) invalid()
    values.set(id,row.value)
  }
  return values
}

const decisionColors = { ALLOW:'#2dd4bf', REQUIRE_CONFIRMATION:'#fbbf24', REVIEW:'#fb923c', BLOCK:'#f87171' }
const severityColors = { LOW:'#4ade80', MEDIUM:'#fbbf24', HIGH:'#fb923c', CRITICAL:'#fb7185' }

export function dashboard(api:Client, {from,to,bucket}:Period) {
  const range = {from,to}
  const requests = {...range,scope:'requests' as const}
  const events = {...range,scope:'events' as const}

  async function summary(scope:'requests'|'events',signal:AbortSignal) {
    const s = await api.request('get','/security/stats',{query:{...range,scope},signal})
    if (!s || ![s.total,s.blocked,s.allowed,s.review,s.confirmation].every(count) ||
        s.blocked+s.allowed+s.review+s.confirmation !== s.total) invalid()
    return s
  }

  return {
    messages: (signal:AbortSignal)=>summary('requests',signal),
    events: (signal:AbortSignal)=>summary('events',signal),
    async activity(signal:AbortSignal) {
      const rows = items(await api.request('get','/security/stats/activity',{
        query:{...requests,bucket},signal,
      }))
      const seen = new Set<number>()
      return rows.map(row=>{
        const time = Date.parse(row?.bucket)
        if (!Number.isFinite(time) || seen.has(time) || !count(row.total) ||
            !count(row.blocked) || row.blocked>row.total) invalid()
        seen.add(time)
        const iso = new Date(time).toISOString()
        const day = bucket==='hour' ? iso.slice(11,16) : iso.slice(8,10)+'.'+iso.slice(5,7)
        return {day,time,total:row.total,blocked:row.blocked}
      }).sort((a,b)=>a.time-b.time)
    },
    async decisions(signal:AbortSignal) {
      const rows = items(await api.request('get','/security/stats/decisions',{query:requests,signal}))
      const values = distribution(rows,decisionLabels,r=>r.decision)
      return (Object.keys(decisionColors) as (keyof typeof decisionColors)[]).map(decision=>({
        decision,name:decisionLabels[decision],color:decisionColors[decision],value:values.get(decision) ?? 0,
      }))
    },
    async severity(signal:AbortSignal) {
      const rows = items(await api.request('get','/security/stats/severity',{query:events,signal}))
      const values = distribution(rows,severityLabels,r=>r.severity)
      return (Object.keys(severityColors) as (keyof typeof severityColors)[]).map(severity=>({
        severity,name:severityLabels[severity],color:severityColors[severity],value:values.get(severity) ?? 0,
      }))
    },
    async threats(signal:AbortSignal) {
      const rows = items(await api.request('get','/security/stats/categories',{query:range,signal}))
      const values = distribution(rows,categories,r=>r.category)
      return Array.from(values,([category,value])=>({category,name:categories[category],value}))
        .filter(v=>v.value>0).sort((a,b)=>b.value-a.value)
    },
    async recent(signal:AbortSignal) {
      const {rows} = await listEvents(api,defaultEventFilters,{...extraDefaults,...range},1,signal)
      const format = new Intl.DateTimeFormat('ru-RU',{
        day:'2-digit',month:'2-digit',hour:'2-digit',minute:'2-digit',second:'2-digit',timeZone:'UTC',
      })
      return rows.slice(0,5).map(e=>({
        id:e.id,time:format.format(new Date(e.created_at)),title:e.title,
        riskScore:e.security.risk_score,severity:e.security.severity,decision:e.security.decision,
      }))
    },
  }
}
