import test from 'node:test'
import assert from 'node:assert/strict'
import { openSession } from '../src/features/auth/auth.api.ts'

const user = { id: '1', email: 'test@example.com', roles: ['USER'] }
const input = { email: ' test@example.com ', organization: ' default ', password: ' test ' }
const session = { user, access_token: 'a', refresh_token: 'b' }

test('Вход использует профиль /me и сохраняет пробелы в пароле', async () => {
  const me = { ...user, roles: ['USER','ADMIN'] }
  const result = await openSession(input, new AbortController().signal, () => {}, async (path, init) => {
    if (path === '/api/v1/auth/login') {
      assert.deepEqual(JSON.parse(init.body), { ...input, email: user.email, organization: 'default' })
      return Response.json(session)
    }
    assert.equal(path, '/api/v1/me')
    assert.equal(init.headers.get('authorization'), 'Bearer a')
    return Response.json(me)
  })
  assert.deepEqual(result.user, me)
  result.api.dispose()
})

for (const fields of [{ id: '2' }, { active: false }, { roles: [] }, { roles: ['UNKNOWN'] }]) {
  test('Отказ при недействительном профиле ' + JSON.stringify(fields), async () => {
    await assert.rejects(openSession(input, new AbortController().signal, () => {},
      async path => Response.json(path.endsWith('/me') ? { ...user, ...fields } : session)),
    { code: 'INVALID_USER' })
  })
}
