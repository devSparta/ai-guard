import type { Policy } from './policies.types'

export const MOCK_POLICIES: Policy[] = [
  {
    id: '50000000-0000-4000-8000-000000000001',
    version: 3,
    category: 'PROMPT_INJECTION',
    decision: 'BLOCK',
    enabled: true,
  },
  {
    id: '50000000-0000-4000-8000-000000000002',
    version: 2,
    category: 'PII_LEAK',
    decision: 'REVIEW',
    enabled: true,
  },
  {
    id: '50000000-0000-4000-8000-000000000003',
    version: 1,
    category: 'SECRET_LEAK',
    decision: 'BLOCK',
    enabled: true,
  },
  {
    id: '50000000-0000-4000-8000-000000000004',
    version: 1,
    category: 'INDIRECT_PROMPT_INJECTION',
    decision: 'REQUIRE_CONFIRMATION',
    enabled: false,
  },
]
