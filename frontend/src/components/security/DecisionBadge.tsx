
import {
  CheckCircle2,
  ScanEye,
  ClipboardCheck,
  Eye,
  ShieldX,
  CircleHelp,
} from 'lucide-react'

import { Badge } from '@/components/ui/badge'
import type { components } from '@/types/api'

type SecurityDecision =
  components['schemas']['SecuritySummary']['decision']

const decisionConfig = {
  ALLOW: {
    label: 'Разрешено',
    color: '#2dd4bf',
    icon: CheckCircle2,
  },
  ALLOW_WITH_MASKING: {
    label: 'Маскирование',
    color: '#60a5fa',
    icon: ScanEye,
  },
  REQUIRE_CONFIRMATION: {
    label: 'Подтверждение',
    color: '#fbbf24',
    icon: ClipboardCheck,
  },
  REVIEW: {
    label: 'Рассмотрение',
    color: '#fb923c',
    icon: Eye,
  },
  BLOCK: {
    label: 'Блокировка',
    color: '#f87171',
    icon: ShieldX,
  },
} satisfies Record<
  SecurityDecision,
  {
    label: string
    color: string
    icon: typeof CheckCircle2
  }
>

interface DecisionBadgeProps {
  decision: SecurityDecision
}

export function DecisionBadge({
  decision,
}: DecisionBadgeProps) {
  const config = decisionConfig[decision] ?? {
    label: 'Неизвестное решение',
    color: '#94a3b8',
    icon: CircleHelp,
  }

  const Icon = config.icon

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
      <Icon className="size-3.5!" />
      {config.label}
    </Badge>
  )
}
