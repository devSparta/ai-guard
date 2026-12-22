import {
  Files,
  FileText,
  Type,
} from 'lucide-react'

import {
  DOCUMENT_NAME_MAX_LENGTH,
  DOCUMENT_CONTENT_MAX_LENGTH,
} from '../documents.constants'

interface DocumentStatsCardsProps {
  totalCount: number
}

export function DocumentStatsCards({
  totalCount,
}: DocumentStatsCardsProps) {
  const cards = [
    {
      title: 'Мои документы',
      value: totalCount,
      description: 'В текущем списке',
      icon: Files,
    },
    {
      title: 'Лимит текста',
      value: DOCUMENT_CONTENT_MAX_LENGTH,
      description: 'Символов на документ',
      icon: FileText,
    },
    {
      title: 'Лимит названия',
      value: DOCUMENT_NAME_MAX_LENGTH,
      description: 'Символов',
      icon: Type,
    },
  ]

  return (
    <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
      {cards.map((card) => {
        const Icon = card.icon

        return (
          <div
            key={card.title}
            className="rounded-xl border border-border bg-card p-5"
          >
            <div className="flex items-center justify-between gap-3">
              <span className="text-sm text-muted-foreground">
                {card.title}
              </span>

              <div className="flex size-10 items-center justify-center rounded-lg bg-primary/10">
                <Icon className="size-5 text-primary" />
              </div>
            </div>

            <div className="mt-4 text-3xl font-semibold tracking-tight">
              {card.value.toLocaleString('ru-RU')}
            </div>

            <p className="mt-2 text-xs text-muted-foreground">
              {card.description}
            </p>
          </div>
        )
      })}
    </div>
  )
}