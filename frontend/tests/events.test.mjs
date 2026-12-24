import test from 'node:test'
import assert from 'node:assert/strict'
import { createApiClient } from '../src/api/client.ts'
function client(response, status = 200) {
  const calls = []
  const api = createApiClient({ access_token: 'test' }, undefined, async (url, init) => {
    calls.push({ url, ...init })
    return Response.json(response, { status })
  })
  return { calls, api }
}
import { listEvents, eventDetails, eventStats, extraDefaults, problem } from '../src/features/security-events/security-events.api.ts'
import { defaultEventFilters as defaults } from '../src/features/security-events/security-events.constants.ts'

const id = '00000000-0000-4000-8000-000000000001'
const event = {id,user_id:id,request_id:id,trace_id:id,created_at:'2026-12-01T00:00:00Z',
  source_type:'USER_INPUT',categories:['PII_LEAK'],security:{decision:'BLOCK',severity:'HIGH',risk_score:90,reason_codes:[]}}

test('Серверный total и смещение второй страницы без ALL',async()=>{
  const {api,calls}=client({items:[event],total:11})
  const {rows,total}=await listEvents(api,defaults,extraDefaults,2)
  assert.equal(total,11)
  assert.equal(rows[0].title,'Утечка персональных данных')
  assert.equal(calls[0].url,'/api/v1/security/events?limit=10&offset=10&sort=newest')
})

test('Фильтры журнала, нулевой риск и перевод дат в UTC',async()=>{
  const {api,calls}=client({items:[],total:0})
  const filters={search:'  А & Б ',severity:'HIGH',sourceType:'USER_INPUT',decision:'BLOCK',sortBy:'risk-desc'}
  const more={category:'PII_LEAK',risk_min:'0',risk_max:'90',from:'2026-12-01T03:00:00+03:00',to:'2026-12-02T00:00:00Z',user_id:id,request_id:id}
  await listEvents(api,filters,more,1)
  const params=new URL(calls[0].url,'http://localhost').searchParams
  assert.deepEqual(Object.fromEntries(params),{...more,from:'2026-12-01T00:00:00.000Z',to:'2026-12-02T00:00:00.000Z',
    limit:'10',offset:'0',sort:'risk-desc',decision:'BLOCK',severity:'HIGH',source_type:'USER_INPUT',search:'А & Б'})
})

test('Проверка диапазона риска, времени и UUID',()=>{
  for(const bad of [{risk_max:'101'},{risk_min:'40',risk_max:'30'},{from:'2026-02-03',to:'2026-01-01'},{user_id:'wrong'}])
    assert.ok(problem({...extraDefaults,...bad}))
})

test('Пустая выборка',async()=>{
  assert.deepEqual(await listEvents(client({total:0,items:[]}).api,defaults,extraDefaults,1),{rows:[],total:0})
})

test('Ошибочные данные журнала отклоняются',async()=>{
  for(const data of [{items:[]},{items:[event,event],total:2},{items:[{...event,security:null}],total:1}])
    await assert.rejects(listEvents(client(data).api,defaults,extraDefaults,1))
})

test('Получение события по UUID',async()=>{
  const {api,calls}=client(event)
  assert.equal((await eventDetails(api,id)).id,id)
  assert.equal(calls[0].url,'/api/v1/security/events/'+id)
})

test('Несовпадение UUID события',async()=>{
  await assert.rejects(eventDetails(client(event).api,id.slice(0,-1)+'2'))
})

test('Некорректный UUID не отправляется',async()=>{
  const {api,calls}=client(event)
  await assert.rejects(eventDetails(api,'wrong'),{status:404})
  assert.equal(calls.length,0)
})

test('Сводка запрашивает scope=events',async()=>{
  const {api,calls}=client({total:1,allowed:0,blocked:1,confirmation:0,review:0})
  assert.equal((await eventStats(api)).blocked,1)
  assert.equal(calls[0].url,'/api/v1/security/stats?scope=events')
})

for(const status of [403,404,429]) test('Ошибка журнала '+status,async()=>{
  const {api,calls}=client({},status)
  await assert.rejects(eventDetails(api,id),{status})
  assert.equal(calls.length,1)
})
