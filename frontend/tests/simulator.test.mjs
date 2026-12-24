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
import { simulate, simulationError } from '../src/features/simulator/simulator.api.ts'
import { SIMULATION_SOURCE_TYPES } from '../src/features/simulator/simulator.constants.ts'

const input = {content:'  Тест\n',source_type:'USER_INPUT'}
const result = {decision:'ALLOW',severity:'LOW',risk_score:0,reason_codes:[]}

for (const source_type of SIMULATION_SOURCE_TYPES) {
  test('Симуляция сохраняет текст и источник '+source_type,async()=>{
    const {api,calls}=client(result)
    assert.deepEqual(await simulate(api,{...input,source_type,extra:true}),result)
    assert.equal(calls[0].method,'POST')
    assert.equal(calls[0].url,'/api/v1/simulator/attacks')
    assert.deepEqual(JSON.parse(calls[0].body),{content:input.content,source_type})
  })
}

test('Все решения, категории и верхняя граница риска',async()=>{
  for (const decision of ['ALLOW','BLOCK','REVIEW','REQUIRE_CONFIRMATION']) {
    const data={decision,severity:'CRITICAL',risk_score:100,reason_codes:['TEST'],categories:['PII_LEAK']}
    assert.deepEqual(await simulate(client(data).api,input),data)
  }
})

test('Предел в 16 000 символов Unicode',async()=>{
  const {api,calls}=client(result)
  await simulate(api,{...input,content:'🙂'.repeat(16000)})
  await assert.rejects(simulate(api,{...input,content:'🙂'.repeat(16001)}))
  assert.equal(calls.length,1)
})

test('Пустой текст и неизвестный источник отклоняются до отправки',async()=>{
  const {api,calls}=client(result)
  for (const bad of [{content:' \n '},{source_type:'UNKNOWN'}])
    await assert.rejects(simulate(api,{...input,...bad}))
  assert.equal(calls.length,0)
})

test('Ошибочные результаты не отображаются как решение',async()=>{
  for (const bad of [{decision:'UNKNOWN'},{risk_score:-1},{risk_score:101},{risk_score:1.5},
    {severity:'INVALID'},{reason_codes:null},{reason_codes:[1]},{categories:['UNKNOWN']}])
    await assert.rejects(simulate(client({...result,...bad}).api,input),{code:'INVALID_RESPONSE'})
})

for (const status of [403,422,429,500]) test('Симулятор без автоповтора при '+status,async()=>{
  const {api,calls}=client({},status)
  await assert.rejects(simulate(api,input),{status})
  assert.equal(calls.length,1)
})

test('Подсказка для 429 сохраняет задержку и идентификатор',async()=>{
  const api=createApiClient({access_token:'test'},undefined,async()=>Response.json({},{
    status:429,headers:{'Retry-After':'12','X-Request-ID':'test-id'},
  }))
  await assert.rejects(simulate(api,input),e=>/12 с.*test-id/.test(simulationError(e)))
})

test('Отмена при уходе со страницы',async()=>{
  const {api,calls}=client(result)
  await assert.rejects(simulate(api,input,AbortSignal.abort()))
  assert.equal(calls.length,0)
})
