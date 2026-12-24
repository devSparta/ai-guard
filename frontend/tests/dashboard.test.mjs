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
import { dashboard, period } from '../src/features/dashboard/dashboard.api.ts'

const now = new Date('2026-01-02T04:03:02Z')
const range = period(7,now)
const signal = new AbortController().signal
const stats = {total:10,allowed:4,blocked:3,review:2,confirmation:1}
function fixture(response,status) {
  const {api,calls} = client(response,status)
  return {data:dashboard(api,range),calls}
}
function query(call) {
  return Object.fromEntries(new URL(call.url,'http://localhost').searchParams)
}
test('Семь календарных дней UTC через границу года',()=>{
  assert.deepEqual(range,{bucket:'day',from:'2025-12-27T00:00:00.000Z',to:now.toISOString()})
})
test('Сегодня по часам, 30 дней по дням',()=>{
  assert.equal(period(1,now).bucket,'hour')
  assert.equal(period(1,now).from,'2026-01-02T00:00:00.000Z')
  assert.equal(period(30,now).from,'2025-12-04T00:00:00.000Z')
})
test('Сводки сообщений и событий разделены',async()=>{
  const {data,calls}=fixture(stats)
  await data.messages(signal)
  await data.events(signal)
  assert.deepEqual(calls.map(query),['requests','events'].map(scope=>({scope,from:range.from,to:range.to})))
})
test('Отклоняется несогласованная сводка',async()=>{
  await assert.rejects(fixture({...stats,total:2}).data.events(signal))
})
test('Активность сообщений сортируется по UTC',async()=>{
  const {data,calls}=fixture({items:[range.to,range.from].map(bucket=>({bucket,total:2,blocked:1}))})
  assert.deepEqual((await data.activity(signal)).map(r=>r.day),['27.12','02.01'])
  assert.deepEqual(query(calls[0]),{...range,scope:'requests'})
})
test('Блокировок не может быть больше сообщений',async()=>{
  await assert.rejects(fixture({items:[{bucket:range.from,total:1,blocked:2}]}).data.activity(signal))
})
test('Решения по сообщениям с пропущенными группами',async()=>{
  const {data,calls}=fixture({items:[{decision:'REVIEW',value:2}]})
  assert.deepEqual((await data.decisions(signal)).map(r=>r.value),[0,0,2,0])
  assert.equal(query(calls[0]).scope,'requests')
})
test('Критичность учитывает события',async()=>{
  const {data,calls}=fixture({items:[{severity:'HIGH',value:4}]})
  assert.equal((await data.severity(signal))[2].value,4)
  assert.equal(query(calls[0]).scope,'events')
})
test('Категории передают только период',async()=>{
  const {data,calls}=fixture({items:[{category:'PII_LEAK',value:1},{category:'SECRET_LEAK',value:3}]})
  assert.equal((await data.threats(signal))[0].category,'SECRET_LEAK')
  assert.deepEqual(query(calls[0]),{from:range.from,to:range.to})
})
test('Повторная категория отклоняется',async()=>{
  await assert.rejects(fixture({items:Array(2).fill({category:'PII_LEAK',value:2})}).data.threats(signal))
})
test('Последние события за тот же период',async()=>{
  const {data,calls}=fixture({items:[],total:0})
  assert.deepEqual(await data.recent(signal),[])
  assert.deepEqual(query(calls[0]),{from:range.from,to:range.to,sort:'newest',limit:'10',offset:'0'})
})
test('Ограничение запросов без автоматического повтора',async()=>{
  const {data,calls}=fixture({},429)
  await assert.rejects(data.messages(signal),{status:429})
  assert.equal(calls.length,1)
})
