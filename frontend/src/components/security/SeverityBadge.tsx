
import { Badge } from '@/components/ui/badge'
import type { components } from '@/types/api'

type Severity =
  components['schemas']['SecuritySummary']['severity']

const severityConfig = {
  LOW: {
    label: 'Низкий',
    color: '#4ade80',
  },
  MEDIUM: {
    label: 'Средний',
    color: '#fbbf24',
  },
  HIGH: {
    label: 'Высокий',
    color: '#fb923c',
  },
  CRITICAL: {
    label: 'Критический',
    color: '#fb7185',
  },
} satisfies Record<
  Severity,
  {
    label: string
    color: string
  }
>

interface SeverityBadgeProps {
  severity: Severity
}

export function SeverityBadge({
  severity,
}: SeverityBadgeProps) {
  const config = severityConfig[severity] ?? {
    label: 'Неизвестный',
    color: '#94a3b8',
  }

  return (
    <Badge
      variant="outline"
      className="h-auto gap-1.5 rounded-md px-2.5 py-1 font-medium"
      style={{
        color: config.color,
        backgroundColor: `${config.color}12`,
        borderColor: `${config.color}25`,
      }}
    >
      <span
        className="size-1.5 shrink-0 rounded-full"
        style={{
          backgroundColor: config.color,
        }}
      />

      {config.label}
    </Badge>
  )
}
