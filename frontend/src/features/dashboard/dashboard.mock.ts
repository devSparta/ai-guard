
import type { components } from '@/types/api'
import { mockSecurityEvents } from '@/features/security-events/security-events.mock'

export type DashboardStats = components['schemas']['Stats']

export const mockStats: DashboardStats = {
  total: 12846,
  blocked: 384,
  masked: 142,
  review: 27,
  confirmation: 56,
}

export const mockActivity = [
  { day: 'Пн', total: 1540, blocked: 42 },
  { day: 'Вт', total: 1820, blocked: 58 },
  { day: 'Ср', total: 1675, blocked: 47 },
  { day: 'Чт', total: 2130, blocked: 71 },
  { day: 'Пт', total: 1946, blocked: 62 },
  { day: 'Сб', total: 1725, blocked: 45 },
  { day: 'Вс', total: 2010, blocked: 59 },
]

export const mockDecisions = [
  {
    name: 'Разрешено',
    decision: 'ALLOW',
    value: 12237,
    color: '#2dd4bf',
  },
  {
    name: 'Маскирование',
    decision: 'ALLOW_WITH_MASKING',
    value: 142,
    color: '#60a5fa',
  },
  {
    name: 'Подтверждение',
    decision: 'REQUIRE_CONFIRMATION',
    value: 56,
    color: '#fbbf24',
  },
  {
    name: 'Рассмотрение',
    decision: 'REVIEW',
    value: 27,
    color: '#fb923c',
  },
  {
    name: 'Блокировка',
    decision: 'BLOCK',
    value: 384,
    color: '#f87171',
  },
]

export const mockSeverity = [
  {
    name: 'Низкий',
    severity: 'LOW',
    value: 11740,
    color: '#4ade80',
  },
  {
    name: 'Средний',
    severity: 'MEDIUM',
    value: 684,
    color: '#fbbf24',
  },
  {
    name: 'Высокий',
    severity: 'HIGH',
    value: 318,
    color: '#fb923c',
  },
  {
    name: 'Критический',
    severity: 'CRITICAL',
    value: 104,
    color: '#fb7185',
  },
]


export interface DashboardEvent {
  id: string
  time: string
  title: string
  riskScore: number
  severity: components['schemas']['SecuritySummary']['severity']
  decision: components['schemas']['SecuritySummary']['decision']
}

export const mockRecentEvents: DashboardEvent[] =
  mockSecurityEvents.slice(0, 5).map((event) => ({
    id: event.id,
    time: event.created_at.slice(11, 19),
    title: event.title,
    riskScore: event.security.risk_score,
    severity: event.security.severity,
    decision: event.security.decision,
  }))