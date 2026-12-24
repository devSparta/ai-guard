import {
  useEffect,
  useRef,
} from 'react'

import {
  UserMessage,
} from './UserMessage'

import {
  AssistantMessage,
} from './AssistantMessage'

import {
  ChatLoadingIndicator,
} from './ChatLoadingIndicator'

import {
  ChatError,
} from './ChatError'

import {
  ChatPendingApproval,
} from './ChatPendingApproval'

import type {
  ChatTurn,
} from '../chat.types'

interface ChatMessageListProps {
  turns: ChatTurn[]
  isSendingMessage: boolean
  onRetry: (clientMessageId: string) => void
}

export function ChatMessageList({
  turns,
  isSendingMessage,
  onRetry,
}: ChatMessageListProps) {
  const containerRef =
    useRef<HTMLDivElement>(null)

  const shouldFollowRef =
    useRef(true)

  function handleScroll(): void {
    const container = containerRef.current

    if (!container) {
      return
    }

    const distanceFromBottom =
      container.scrollHeight -
      container.scrollTop -
      container.clientHeight

    shouldFollowRef.current =
      distanceFromBottom < 120
  }

  useEffect(() => {
    const container = containerRef.current

    if (
      container &&
      shouldFollowRef.current
    ) {
      container.scrollTop =
        container.scrollHeight
    }
  }, [turns])

  return (
    <div
      ref={containerRef}
      onScroll={handleScroll}
      role="region"
      aria-label="История сообщений"
      className="min-h-0 flex-1 overflow-y-auto"
    >

      <div className="mx-auto max-w-3xl space-y-8 px-4 py-6 md:px-6 md:py-8">

        {turns.map((turn) => (
          <article
            key={
              turn.request.client_message_id
            }
            className="min-w-0 space-y-5"
          >

            <UserMessage turn={turn} />

            {turn.status === 'sending' && (
              <ChatLoadingIndicator />
            )}

            {turn.status === 'success' && (
              <>
                <AssistantMessage
                  response={turn.response}
                />

                {turn.response.pending_approval &&
                  turn.response.pending_approval.kind ===
                    turn.response.security.decision && (
                  <div className="ml-12 min-w-0">
                    <ChatPendingApproval
                      key={turn.response.pending_approval.id}
                      sessionId={turn.sessionId}
                      messageId={turn.request.client_message_id}
                      approval={
                        turn.response.pending_approval
                      }
                    />
                  </div>
                )}
              </>
            )}

            {turn.status === 'error' && (
              <ChatError
                error={turn.error}
                disabled={isSendingMessage}
                onRetry={() =>
                  onRetry(
                    turn.request.client_message_id,
                  )
                }
              />
            )}

          </article>
        ))}

      </div>

    </div>
  )
}
