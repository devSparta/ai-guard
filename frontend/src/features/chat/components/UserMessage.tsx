import {
  User,
  Paperclip,
} from 'lucide-react'

import {
  formatChatMessageTime,
} from '../chat.utils'

import type {
  ChatTurn,
} from '../chat.types'

interface UserMessageProps {
  turn: ChatTurn
}

export function UserMessage({
  turn,
}: UserMessageProps) {
  const documentCount =
    turn.request.document_ids?.length ?? 0

  return (
    <div className="flex min-w-0 items-start justify-end gap-3">

      <div className="min-w-0 max-w-[85%] space-y-1.5">

        <div className="flex items-center justify-end gap-2 text-[11px] text-muted-foreground">
          <span>Вы</span>

          <span>·</span>

          <time dateTime={turn.createdAt}>
            {formatChatMessageTime(
              turn.createdAt,
            )}
          </time>
        </div>

        <div className="rounded-2xl rounded-tr-sm bg-secondary px-4 py-3">

          <p className="whitespace-pre-wrap wrap-break-word text-sm leading-relaxed">
            {turn.request.content}
          </p>

          {documentCount > 0 && (
            <div className="mt-3 flex items-center gap-2 border-t border-border pt-3 text-xs text-muted-foreground">
              <Paperclip className="size-3.5 shrink-0" />

              <span>
                Прикреплено документов:{' '}
                {documentCount}
              </span>
            </div>
          )}

        </div>
      </div>

      <div className="flex size-9 shrink-0 items-center justify-center rounded-full bg-secondary text-muted-foreground">
        <User className="size-4" />
      </div>

    </div>
  )
}
