import test from 'node:test'
import assert from 'node:assert/strict'
import { createApiClient } from '../src/api/client.ts'

const user = { id: '1', email: 'demo@example.com', roles: ['USER'] }
const session = { user, access_token: 'old', refresh_token: 'first' }
const next = { user, access_token: 'new', refresh_token: 'second' }
const denied = () => Response.json({}, { status: 401 })

test('Параллельные 401 используют одну ротацию и повторяют запросы с новым JWT', async () => {
  const changes = []
  const calls = []
  const client = createApiClient(session, s => changes.push(s), async (url, init) => {
    calls.push(url)
    const auth = init.headers.get('Authorization')
    if (url === '/api/v1/auth/refresh') {
      assert.equal(auth, null)
      assert.deepEqual(JSON.parse(init.body), { refresh_token: 'first' })
      return Response.json(next)
    }
    return auth === 'Bearer new' ? Response.json(user) : denied()
  })
  const results = await Promise.all([1, 2].map(() => client.request('get', '/me', {})))
  assert.deepEqual(results, [user, user])
  assert.deepEqual(changes, [next])
  assert.equal(calls.length, 5)
})

test('429 сохраняет код, ID и задержку без повторной отправки', async () => {
  let count = 0
  const client = createApiClient(session, undefined, async url => {
    count++
    assert.equal(url, '/api/v1/approvals/123/resume')
    return Response.json({ error: { code: 'LIMIT', request_id: 'rid' } },
      { status: 429, headers: { 'Retry-After': '15' } })
  })
  await assert.rejects(client.request('post', '/approvals/{approval_id}/resume',
    { path: { approval_id: '123' } }), { status: 429, code: 'LIMIT', requestId: 'rid', retryAfterSeconds: 15 })
  assert.equal(count, 1)
})

test('Параметры запроса сохраняют ноль, кодируют текст и пропускают undefined', async () => {
  const client = createApiClient(session, undefined, async url => Response.json({ url }))
  const result = await client.request('get', '/security/events',
    { query: { offset: 0, search: 'A & B', limit: undefined } })
  assert.equal(result.url, '/api/v1/security/events?offset=0&search=A+%26+B')
})

test('При отказе refresh клиент завершает сессию один раз', async () => {
  const changes = []
  const client = createApiClient(session, s => changes.push(s), denied)
  await assert.rejects(client.request('get', '/me', {}), { status: 401 })
  assert.deepEqual(changes, [null])
  await assert.rejects(client.request('get', '/me', {}), { code: 'NO_SESSION' })
})

test('Авторизация без JWT и без повторов', async () => {
  let count = 0
  const client = createApiClient(session, undefined, async (_, init) => {
    count++
    assert.equal(init.headers.has('Authorization'), false)
    return denied()
  })
  await assert.rejects(client.request('post', '/auth/login', { body: {} }), { status: 401 })
  assert.equal(count, 1)
})

test('HTML от прокси не считается корректным ответом', async () => {
  const client = createApiClient(session, undefined, async () => new Response('<html>'))
  await assert.rejects(client.request('get', '/me', {}), { code: 'INVALID_RESPONSE' })
})
