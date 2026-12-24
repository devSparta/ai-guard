import test from 'node:test'
import assert from 'node:assert/strict'
import { createApiClient } from '../src/api/client.ts'
import { queue, details, decide, resume } from "../src/features/approvals/approvals.api.ts"
function client(response, status = 200) {
  const calls = []
  const api = createApiClient({ access_token: 'test' }, undefined, async (url, init) => {
    calls.push({ url, ...init })
    return Response.json(response, { status })
  })
  return { calls, api }
}

const signal = new AbortController().signal
const pending = { id:'a', user_id:'u', request_id:'r', session_id:'s', client_message_id:'m',
  kind:'REVIEW',status:'PENDING',reason_codes:[],expires_at:'2099-01-01T00:00:00Z',can_resume:false }
const approved = {...pending,status:'APPROVED',can_resume:true}

test('Очередь загружает следующую страницу',async () => {
  const api = createApiClient({access_token:'token'},undefined,async url =>
    Response.json({items:url.endsWith('offset=0') ? Array.from({length:50},(_,i)=>({...pending,id:String(i)})) : [pending]}))
  assert.equal((await queue(api,signal)).length,51)
})

test('Несовпадение ID заявки',async () => {
  await assert.rejects(details(client(pending).api,'other'),/Некорректный/)
})

test('Аналитик решает чужой REVIEW без возобновления',async () => {
  const {api,calls} = client({ok:true})
  await decide(api,pending,'SECURITY_ANALYST','reviewer','APPROVED')
  assert.equal(calls.length,1)
  assert.equal(calls[0].url,'/api/v1/approvals/a/decision')
  assert.deepEqual(JSON.parse(calls[0].body),{decision:'APPROVED'})
})

test('Запрет собственного REVIEW и просроченного подтверждения',async () => {
  const {api,calls} = client({ok:true})
  await assert.rejects(decide(api,pending,'ADMIN','u','APPROVED'))
  await assert.rejects(decide(api,{...pending,kind:'REQUIRE_CONFIRMATION',expires_at:'2000-01-01'},'USER','u','APPROVED'))
  assert.equal(calls.length,0)
})

test('Отклонение автором',async () => {
  const {api,calls} = client({ok:true})
  await decide(api,{...pending,kind:'REQUIRE_CONFIRMATION'},'USER','u','REJECTED')
  assert.deepEqual(JSON.parse(calls[0].body),{decision:'REJECTED'})
})

test('Возобновление только автором после разрешения сервера',async () => {
  const {api,calls} = client({})
  await assert.rejects(resume(api,approved,'reviewer'))
  await assert.rejects(resume(api,{...approved,can_resume:false},'u'))
  for (const status of ['USED','REJECTED','PENDING','EXPIRED'])
    await assert.rejects(resume(api,{...approved,status},'u'))
  assert.equal(calls.length,0)
})

test('Resume без исходного сообщения',async () => {
  const result = {security:{decision:'BLOCK',risk_score:95,severity:'HIGH',reason_codes:[]}}
  const {api,calls} = client(result)
  assert.deepEqual(await resume(api,approved,'u'),result)
  assert.equal(calls[0].url,'/api/v1/approvals/a/resume')
  assert.equal(calls[0].body,undefined)
})

test('Конфликт 409 не повторяет resume',async () => {
  const {api,calls} = client({},409)
  await assert.rejects(resume(api,approved,'u'),{status:409})
  assert.equal(calls.length,1)
})
