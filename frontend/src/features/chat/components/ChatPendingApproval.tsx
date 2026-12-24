import { useEffect, useState } from 'react'
import { useChat } from '../useChat'
import { allowed, details, failure } from '../../approvals/approvals.api'
import { useAuth } from '@/features/auth/useAuth'
import {
  ClipboardCheck,
  Eye,
  Clock,
  ArrowUpRight,
} from 'lucide-react'

import { Link } from 'react-router-dom'

import type {
  ChatPendingApproval as PendingApproval,
} from '../chat.types'

interface ChatPendingApprovalProps {
  sessionId: string
  messageId: string
  approval: PendingApproval
}

function formatExpiration(value: string): string {
  const date = new Date(value)

  if (Number.isNaN(date.getTime())) {
    return 'Не указано'
  }

  return new Intl.DateTimeFormat('ru-RU', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  }).format(date)
}

export function ChatPendingApproval({
  approval, sessionId, messageId,
}: ChatPendingApprovalProps) {
  const { isDemo, api, user } = useAuth()
  const { resumeApproval } = useChat()
  const [status, setStatus] = useState('')
  const [attempt, retry] = useState(0)
  useEffect(() => {
    if (!api || !user) return
    const c = new AbortController()
    let timer: ReturnType<typeof setTimeout>
    async function inspect() {
      if (!api || !user || c.signal.aborted) return
      try {
        const a = await details(api, approval.id, c.signal)
        if (c.signal.aborted) return
        if (a.user_id !== user.id || a.session_id !== sessionId || a.client_message_id !== messageId ||
          a.kind !== approval.kind) throw new Error('Несовпадение заявки')
        if (allowed(a,user.id)) {
          setStatus('Обработка возобновляется…')
          await resumeApproval(a)
        } else if (a.status === 'PENDING' && Date.parse(a.expires_at) > Date.now()) {
          setStatus('')
          timer = setTimeout(inspect, 10000)
        } else {
          setStatus(a.status === 'USED' ? 'Запрос уже возобновлён. Обновите историю чата.'
            : a.status === 'APPROVED' ? 'Одобрено. Сервер пока не разрешил продолжение.'
            : a.status === 'REJECTED' ? 'Заявка отклонена.' : 'Срок согласования истёк.')
        }
      } catch (e) {
        if (!c.signal.aborted) setStatus(failure(e))
      }
    }
    void inspect()
    return () => { c.abort(); clearTimeout(timer) }
  }, [api,user,approval.id,approval.kind,sessionId,messageId,resumeApproval,attempt])
  if (status) return <div role="status" className="rounded-lg border p-4 text-sm">
    {status} {status !== 'Обработка возобновляется…' &&
      <button className="text-primary underline" onClick={() => retry(n => n+1)}>Проверить статус</button>}
  </div>
  const isConfirmation =
    approval.kind === 'REQUIRE_CONFIRMATION'

  const Icon = isConfirmation
    ? ClipboardCheck
    : Eye

  const color = isConfirmation
    ? '#fbbf24'
    : '#fb923c'

  return (
    <section
      aria-label="Ожидающее согласование"
      className="min-w-0 space-y-3 rounded-xl border p-4"
      style={{
        borderColor: `${color}35`,
        backgroundColor: `${color}08`,
      }}
    >

      <div className="flex items-center gap-2">
        <Icon
          className="size-4 shrink-0"
          style={{ color }}
        />

        <h3
          className="text-sm font-medium"
          style={{ color }}
        >
          {isConfirmation
            ? 'Ожидается подтверждение'
            : 'Ожидается рассмотрение'}
        </h3>
      </div>

      <p className="text-xs leading-relaxed text-muted-foreground">
        {isConfirmation
          ? 'Для продолжения обработки запроса необходимо подтверждение его автора.'
          : 'Для продолжения обработки запроса необходимо решение уполномоченного сотрудника.'}
      </p>

      <div className="space-y-3 rounded-lg border border-border bg-card/50 p-3">

        <div className="space-y-1">
          <p className="text-[11px] text-muted-foreground">
            Идентификатор согласования
          </p>

          <p className="wrap-break-word font-mono text-xs">
            {approval.id}
          </p>
        </div>

        <div className="flex items-start gap-2">
          <Clock className="mt-0.5 size-3.5 shrink-0 text-muted-foreground" />

          <div className="space-y-1">
            <p className="text-[11px] text-muted-foreground">
              Действительно до
            </p>

            <p className="text-xs font-medium">
              {formatExpiration(
                approval.expires_at,
              )}
            </p>
          </div>
        </div>

      </div>

      <Link
        to="/approvals"
        className="inline-flex items-center gap-2 rounded-sm text-xs font-medium text-primary hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
      >
        Открыть раздел согласований

        <ArrowUpRight className="size-3.5" />
      </Link>

      <p className="text-[11px] leading-relaxed text-muted-foreground">
        {isDemo ? 'Демонстрационная заявка.' : 'После одобрения обработка продолжится автоматически в открытом диалоге.'}
      </p>

    </section>
  )
}
