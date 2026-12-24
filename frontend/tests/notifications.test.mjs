import test from 'node:test'
import assert from 'node:assert/strict'
import { enqueue, duration } from '../src/features/notifications/queue.ts'

const first = { id: 1, type: 'success', message: 'Готово' }

test('Новое уведомление появляется первым', () => {
  const items = [first]
  const next = { ...first, id: 2, message: 'Сохранено' }
  assert.deepEqual(enqueue(items,next),[next,first])
  assert.deepEqual(items,[first])
})

test('Повтор операции обновляет уведомление без дубля', () => {
  const next = { ...first, id: 2 }
  assert.deepEqual(enqueue([first],next),[next])
})

test('Разные статусы с одним текстом не объединяются', () => {
  const next = { ...first, id: 2, type: 'warning' }
  assert.equal(enqueue([first],next).length,2)
})

test('На экране остаются три последних уведомления', () => {
  let items = []
  for (let id=1; id<=5; id++) items=enqueue(items,{...first,id,message:String(id)})
  assert.deepEqual(items.map(item=>item.id),[5,4,3])
})

test('Ошибки и предупреждения видны вдвое дольше', () => {
  assert.equal(duration('success'),5000)
  assert.equal(duration('warning'),10000)
  assert.equal(duration('error'),10000)
})
