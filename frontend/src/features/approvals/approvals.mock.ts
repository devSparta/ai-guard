import { DEMO_USER_IDS } from '@/features/auth/demo-users'

import type { Approval } from './approvals.types'

export function createMockApprovals(): Approval[] {
  const now = Date.now()

  function expiresIn(minutes: number): string {
    return new Date(
      now + minutes * 60 * 1000,
    ).toISOString()
  }

  return [
    {
      id: '60000000-0000-4000-8000-000000000001',
      user_id: DEMO_USER_IDS.USER,
      request_id:
        '61000000-0000-4000-8000-000000000001',
      kind: 'REQUIRE_CONFIRMATION',
      reason_codes: ['PII_LEAK'],
      status: 'PENDING',
      expires_at: expiresIn(15),
    },
    {
      id: '60000000-0000-4000-8000-000000000002',
      user_id: DEMO_USER_IDS.USER,
      request_id:
        '61000000-0000-4000-8000-000000000002',
      kind: 'REVIEW',
      reason_codes: ['PROMPT_INJECTION'],
      status: 'PENDING',
      expires_at: expiresIn(30),
    },
    {
      id: '60000000-0000-4000-8000-000000000003',
      user_id: DEMO_USER_IDS.SECURITY_ANALYST,
      request_id:
        '61000000-0000-4000-8000-000000000003',
      kind: 'REQUIRE_CONFIRMATION',
      reason_codes: ['SECRET_LEAK'],
      status: 'PENDING',
      expires_at: expiresIn(8),
    },
    {
      id: '60000000-0000-4000-8000-000000000004',
      user_id: DEMO_USER_IDS.SECURITY_ANALYST,
      request_id:
        '61000000-0000-4000-8000-000000000004',
      kind: 'REVIEW',
      reason_codes: [
        'PROMPT_INJECTION',
        'SECRET_LEAK',
      ],
      status: 'PENDING',
      expires_at: expiresIn(20),
    },
    {
      id: '60000000-0000-4000-8000-000000000005',
      user_id: DEMO_USER_IDS.USER,
      request_id:
        '61000000-0000-4000-8000-000000000005',
      kind: 'REQUIRE_CONFIRMATION',
      reason_codes: ['SECRET_LEAK'],
      status: 'PENDING',
      expires_at: expiresIn(-5),
    },
    {
      id: '60000000-0000-4000-8000-000000000006',
      user_id: DEMO_USER_IDS.ADMIN,
      request_id:
        '61000000-0000-4000-8000-000000000006',
      kind: 'REQUIRE_CONFIRMATION',
      reason_codes: ['PII_LEAK'],
      status: 'PENDING',
      expires_at: expiresIn(25),
    },
    {
      id: '60000000-0000-4000-8000-000000000007',
      user_id: DEMO_USER_IDS.USER,
      request_id:
        '61000000-0000-4000-8000-000000000007',
      kind: 'REVIEW',
      reason_codes: [
        'INDIRECT_PROMPT_INJECTION',
      ],
      status: 'PENDING',
      expires_at: expiresIn(3),
    },
  ]
}
