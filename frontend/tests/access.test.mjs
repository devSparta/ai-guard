import test from 'node:test'
import assert from 'node:assert/strict'
import { accessFor } from '../src/features/auth/access.ts'
import { canViewApproval, canDecideApproval } from '../src/features/approvals/approvals.utils.ts'

const now = 100000
const approval = { user_id: 'owner', kind: 'REVIEW', status: 'PENDING', expires_at: new Date(now + 500).toISOString() }
for (const role of ['USER', 'SECURITY_ANALYST', 'ADMIN']) {
  test(role + ' — страницы и политики', () => {
    assert.deepEqual(accessFor([role]), { role, canViewSecurity: role !== 'USER', canManagePolicies: role === 'ADMIN' })
  })
  test(role + ' — автор видит свою заявку REVIEW без права решить её', () => {
    assert.ok(canViewApproval(approval, role, 'owner'))
    assert.equal(canDecideApproval(approval, role, 'owner', now), false)
  })
  test(role + ' — чужая заявка REVIEW', () => {
    assert.equal(canViewApproval(approval, role, 'other'), role !== 'USER')
    assert.equal(canDecideApproval(approval, role, 'other', now), role !== 'USER')
    assert.equal(canDecideApproval(approval, role, 'other', now + 500), false)
  })
  test(role + ' — подтверждение только автором', () => {
    const item = { ...approval, kind: 'REQUIRE_CONFIRMATION' }
    assert.ok(canDecideApproval(item, role, 'owner', now))
    assert.equal(canViewApproval(item, role, 'other'), false)
    assert.equal(canDecideApproval(item, role, 'other', now), false)
    assert.equal(canDecideApproval({ ...item, status: 'USED' }, role, 'owner', now), false)
  })
}
test('Порядок ролей не влияет на права', () => {
  assert.deepEqual(accessFor(['USER','ADMIN','SECURITY_ANALYST']), accessFor(['ADMIN']))
  assert.deepEqual(accessFor(['SECURITY_ANALYST','USER']), accessFor(['SECURITY_ANALYST']))
  assert.equal(canDecideApproval(approval, 'ADMIN', '', now), false)
})
