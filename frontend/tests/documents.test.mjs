import test from 'node:test'
import assert from 'node:assert/strict'
import { createApiClient } from '../src/api/client.ts'
import { createDocument, listDocuments, deleteDocument, mergeDocuments } from '../src/features/documents/documents.api.ts'

const item = { id: 'doc', name: 'Регламент', created_at: '2026-12-23T12:00:00Z' }
function client(response, status = 200) {
  const calls = []
  const api = createApiClient({ access_token: 'test' }, undefined, async (url, init) => {
    calls.push({ url, ...init })
    return Response.json(response, { status })
  })
  return { calls, api }
}

test('Полная порция без total даёт следующий offset', async () => {
  const { api, calls } = client({ items: Array.from({ length: 50 }, (_, i) => ({...item,id:String(i)})) })
  assert.equal((await listDocuments(api, 50)).next, 100)
  assert.equal(calls[0].url, '/api/v1/documents?offset=50&limit=50')
  assert.equal(calls[0].headers.get('Authorization'), 'Bearer test')
})

test('Пустая порция завершает загрузку', async () => {
  assert.deepEqual(await listDocuments(client({ items: [] }).api), {items: [], next: null})
})

test('Повторный ID обновляет строку', () => {
  const updated = { ...item, name: 'Новый' }
  assert.deepEqual(mergeDocuments([item], [updated]), [updated])
})

test('POST передаёт исходный текст и возвращает ID', async () => {
  const { api, calls } = client({id: item.id}, 201)
  const input = { name: item.name, content: ' строка 1\nстрока 2 ' }
  assert.equal(await createDocument(api, input), item.id)
  assert.equal(calls[0].method, 'POST')
  assert.deepEqual(JSON.parse(calls[0].body), input)
})

test('DELETE использует идентификатор и требует ok', async () => {
  const { api, calls } = client({ok:false})
  await assert.rejects(deleteDocument(api, item.id), {code:'INVALID_RESPONSE'})
  assert.equal(calls[0].method,'DELETE')
  assert.equal(calls[0].url,'/api/v1/documents/doc')
})

test('403 не приводит к повторной отправке', async () => {
  const {api,calls} = client({error:{code:'DENIED'}},403)
  await assert.rejects(deleteDocument(api,item.id), {status:403})
  assert.equal(calls.length,1)
})

test('Некорректный список не превращается в пустую таблицу', async () => {
  await assert.rejects(listDocuments(client({items:[{}]}).api), {code:'INVALID_RESPONSE'})
})
