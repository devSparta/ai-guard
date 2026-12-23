import test from 'node:test'
import assert from 'node:assert/strict'
import { createApiClient } from '../src/api/client.ts'
import { newChat, getChats, historyPage, prependHistory, submitChat } from '../src/features/chat/chat.api.ts'
function client(response, status = 200) {
  const calls = []
  const api = createApiClient({ access_token: 'test' }, undefined, async (url, init) => {
    calls.push({ url, ...init })
    return Response.json(response, { status })
  })
  return { calls, api }
}

const signal = new AbortController().signal
const result = { security: { decision: 'ALLOW', severity: 'LOW', risk_score: 0, reason_codes: [] } }
const created_at = '2026-12-24T00:00:00Z'

test('Создание диалога без тела запроса', async () => {
  const { api, calls } = client({ id: 'a' }, 201)
  assert.equal((await newChat(api)).id, 'a')
  assert.equal(calls[0].url, '/api/v1/chat/sessions')
  assert.equal(calls[0].body, undefined)
})

test('Следующая страница диалогов', async () => {
  const items = Array.from({ length: 20 }, (_, i) => ({ id: String(i), created_at }))
  assert.equal((await getChats(client({ items }).api, 20, signal)).next, 40)
})

test('История в порядке диалога без повторов и с отсутствующим текстом', async () => {
  const items = ['b','a'].map(client_message_id => ({ client_message_id, created_at, prompt: null, result }))
  const { rows } = await historyPage(client({ items }).api, 's', 0, signal)
  assert.equal(rows[0].request.content, 'Текст запроса не сохранён')
  assert.deepEqual(prependHistory(rows, [rows[1]]).map(t => t.request.client_message_id), ['a','b'])
})

const body = { content: 'Текст', client_message_id: 'm', document_ids: ['d'] }
test('Передача текста, ID и документов', async () => {
  const { api, calls } = client(result)
  await submitChat(api, 's', body)
  assert.deepEqual(JSON.parse(calls[0].body), body)
  assert.equal(calls[0].url, '/api/v1/chat/sessions/s/messages')
})

test('Шестой документ блокирует отправку', async () => {
  const { api, calls } = client(result)
  await assert.rejects(submitChat(api, 's', { ...body, document_ids: Array(6).fill('d') }))
  assert.equal(calls.length, 0)
})

test('Неизвестное решение отклоняется', async () => {
  const { api } = client({ security: { ...result.security, decision: 'UNKNOWN' } })
  await assert.rejects(submitChat(api, 's', body), /Некорректный ответ/)
})
