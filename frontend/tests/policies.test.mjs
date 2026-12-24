import test from 'node:test'
import assert from 'node:assert/strict'
import { createApiClient } from '../src/api/client.ts'
import { listPolicies, savePolicy } from "../src/features/policies/policies.api.ts"
function client(response, status = 200) {
  const calls = []
  const api = createApiClient({ access_token: 'test' }, undefined, async (url, init) => {
    calls.push({ url, ...init })
    return Response.json(response, { status })
  })
  return { calls, api }
}

const values = {category:'PII_LEAK',decision:'BLOCK',enabled:true}
const policy = {...values,id:'p',version:4}

test('Список последних версий без параметров',async () => {
  const {api,calls} = client({items:[policy]})
  assert.deepEqual(await listPolicies(api),[policy])
  assert.equal(calls[0].url,'/api/v1/policies')
})

test('Пустой список политик допустим',async () => {
  assert.deepEqual(await listPolicies(client({items:[]}).api),[])
})

test('Повторный идентификатор отклоняется',async () => {
  await assert.rejects(listPolicies(client({items:[policy,policy]}).api))
})

test('Создание без клиентских id и version',async () => {
  const {api,calls} = client(policy,201)
  assert.deepEqual(await savePolicy(api,policy),policy)
  assert.equal(calls[0].method,'POST')
  assert.deepEqual(JSON.parse(calls[0].body),values)
})

test('Отключение передаёт текущую версию и принимает серверную',async () => {
  const {api,calls} = client({...policy,enabled:false,version:9})
  assert.equal((await savePolicy(api,{...values,enabled:false},policy)).version,9)
  assert.equal(calls[0].method,'PUT')
  assert.equal(calls[0].url,'/api/v1/policies/p')
  assert.deepEqual(JSON.parse(calls[0].body),{...values,enabled:false,version:4})
})

test('Ответ на обновление другого правила отклоняется',async () => {
  await assert.rejects(savePolicy(client({...policy,id:'other'}).api,values,policy))
})

test('Неизвестное решение и некорректная версия отклоняются',async () => {
  for (const bad of [{decision:'UNKNOWN'},{version:1.5},{enabled:'false'}])
    await assert.rejects(listPolicies(client({items:[{...policy,...bad}]}).api))
})

for (const status of [403,409]) test('Нет повтора PUT при '+status,async () => {
  const {api,calls} = client({},status)
  await assert.rejects(savePolicy(api,values,policy),{status})
  assert.equal(calls.length,1)
})
