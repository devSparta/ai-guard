import { useCallback } from 'react'
import { useLocation } from 'react-router-dom'
import { useAuth } from '@/features/auth/useAuth'
import { eventDetails } from '@/features/security-events/security-events.api'
import { useEventData } from '@/features/security-events/useEventData'
import { useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import {
  ArrowLeft,
  ShieldAlert,
  Activity,
  Fingerprint,
  Copy,
  Check,
  Code2,
  AlertCircle,
} from 'lucide-react'

import { Card } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { DecisionBadge } from '@/components/security/DecisionBadge'
import { SeverityBadge } from '@/components/security/SeverityBadge'

import { mockSecurityEvents } from '@/features/security-events/security-events.mock'
import { sourceTypeLabels } from '@/features/security-events/security-events.constants'

interface DetailRowProps {
  label: string
  value: string
  copyable?: boolean
}

function DetailRow({
  label,
  value,
  copyable = false,
}: DetailRowProps) {
  const [copied, setCopied] = useState(false)
  const [copyError, setCopyError] = useState(false)

  async function handleCopy() {
    try {
      await navigator.clipboard.writeText(value)
      setCopied(true)
      setCopyError(false)
    } catch {
      setCopyError(true)
      setCopied(false)
    }
  }

  return (
    <div className="flex flex-col gap-2 border-b border-border py-4 last:border-b-0 sm:flex-row sm:items-center sm:justify-between">
      <span className="shrink-0 text-sm text-muted-foreground">
        {label}
      </span>

      <div className="flex min-w-0 items-center gap-2">
        <span className="break-all text-sm font-medium">
          {value}
        </span>

        {copyable && (
          <Button
            variant="ghost"
            size="icon"
            className="size-8 shrink-0 text-muted-foreground"
            onClick={handleCopy}
            title={copied ? 'Скопировано' : 'Копировать'}
            aria-label={`Копировать: ${label}`}
          >
            {copied ? (
              <Check className="size-4 text-emerald-400" />
            ) : (
              <Copy className="size-4" />
            )}
          </Button>
        )}

        {copyError && (
          <span role="alert" className="text-xs text-red-400">
            Не удалось скопировать
          </span>
        )}
      </div>
    </div>
  )
}

export function SecurityEventDetailsPage() {
  const { eventId } = useParams<{ eventId: string }>()

  const {api,isDemo} = useAuth()
  const state = useLocation().state
  const [revision,retry] = useState(0)
  return <EventView key={eventId + '-' + revision} id={eventId ?? ''} api={api} isDemo={isDemo}
    state={state} retry={()=>retry(n=>n+1)}/>
}

function EventView({id,api,isDemo,state,retry}:{
  id:string;api:ReturnType<typeof useAuth>['api'];isDemo:boolean;state:unknown;retry:()=>void
}) {
  const load = useCallback((signal:AbortSignal)=>eventDetails(api!,id,signal),[api,id])
  const result = useEventData(load,!!api)
  if (!isDemo && !result) return <p className="p-6" role="status">Загрузка события…</p>
  const event = isDemo ? mockSecurityEvents.find(item=>item.id===id) : result?.data

  if (!event) {
    return (
      <div className="flex min-h-[60vh] flex-col items-center justify-center gap-4 p-6 text-center">
        <div className="flex size-16 items-center justify-center rounded-2xl bg-amber-500/10 text-amber-400">
          <AlertCircle className="size-8" />
        </div>

        <h1 className="text-2xl font-semibold">
          {result?.error ?? "Событие не найдено"}
        </h1>

        {!isDemo && <Button onClick={retry}>Повторить</Button>}

        <Button asChild variant="outline">
          <Link state={state} to="/security/events">
            <ArrowLeft className="size-4" />
            Вернуться к событиям
          </Link>
        </Button>
      </div>
    )
  }

  const security = event.security

  const formattedDate = new Intl.DateTimeFormat('ru-RU', {
    dateStyle: 'medium',
    timeStyle: 'medium',
  }).format(new Date(event.created_at))

  const riskColor = {
    LOW: 'bg-green-400',
    MEDIUM: 'bg-amber-400',
    HIGH: 'bg-orange-400',
    CRITICAL: 'bg-rose-400',
  }[security.severity]

  return (
    <div className="mx-auto w-full max-w-[1600px] space-y-6 p-4 md:p-6">

      {/* Back navigation */}
      <Button
        asChild
        variant="ghost"
        className="-ml-2 gap-2 text-muted-foreground"
      >
        <Link state={state} to="/security/events">
          <ArrowLeft className="size-4" />
          Назад к событиям
        </Link>
      </Button>

      {/* Page heading */}
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-3xl font-semibold tracking-tight">
            {event.title}
          </h1>

          <p className="mt-2 text-sm text-muted-foreground">
            Подробная информация о событии безопасности
          </p>
        </div>

        <DecisionBadge decision={security.decision} />
      </div>

      {/* Demo mode notice */}
      {isDemo && <div className="flex items-center gap-2 rounded-lg border border-amber-500/20 bg-amber-500/5 px-4 py-3 text-sm text-amber-400">
        <span className="size-2 shrink-0 rounded-full bg-amber-400" />
        Отображаются демонстрационные данные. Backend не подключён.
      </div>}

      {/* Security summary */}
      <div className="grid gap-4 md:grid-cols-3">

        <Card className="gap-4 p-5 shadow-none">
          <div className="flex items-center justify-between">
            <span className="text-sm font-medium text-muted-foreground">
              Оценка риска
            </span>

            <div className="rounded-lg bg-primary/10 p-2.5 text-primary">
              <Activity className="size-5" />
            </div>
          </div>

          <div>
            <span className="text-3xl font-semibold tabular-nums">
              {security.risk_score}
            </span>

            <span className="ml-1 text-sm text-muted-foreground">
              / 100
            </span>
          </div>

          <div
            className="h-2 overflow-hidden rounded-full bg-muted"
            role="progressbar"
            aria-label="Оценка риска"
            aria-valuenow={security.risk_score}
            aria-valuemin={0}
            aria-valuemax={100}
          >
            <div
              className={`h-full rounded-full ${riskColor}`}
              style={{ width: `${security.risk_score}%` }}
            />
          </div>
        </Card>

        <Card className="gap-4 p-5 shadow-none">
          <div className="flex items-center justify-between">
            <span className="text-sm font-medium text-muted-foreground">
              Критичность
            </span>

            <div className="rounded-lg bg-orange-500/10 p-2.5 text-orange-400">
              <ShieldAlert className="size-5" />
            </div>
          </div>

          <div>
            <SeverityBadge severity={security.severity} />
          </div>

          <p className="font-mono text-xs text-muted-foreground">
            {security.severity}
          </p>
        </Card>

        <Card className="gap-4 p-5 shadow-none">
          <div className="flex items-center justify-between">
            <span className="text-sm font-medium text-muted-foreground">
              Решение безопасности
            </span>

            <div className="rounded-lg bg-primary/10 p-2.5 text-primary">
              <Fingerprint className="size-5" />
            </div>
          </div>

          <div>
            <DecisionBadge decision={security.decision} />
          </div>

          <p className="font-mono text-xs text-muted-foreground">
            {security.decision}
          </p>
        </Card>
      </div>

      {/* Event information */}
      <Card className="gap-0 p-5 shadow-none">
        <h2 className="text-lg font-semibold">
          Информация о событии
        </h2>

        <p className="mb-4 mt-1 text-sm text-muted-foreground">
          Основные сведения и идентификаторы для отслеживания
        </p>

        <div className="border-t border-border">
          <DetailRow
            label="Название события"
            value={event.title}
          />

          <DetailRow
            label="Дата и время"
            value={formattedDate}
          />

          <DetailRow
            label="Источник"
            value={sourceTypeLabels[event.source_type]}
          />

          <DetailRow
            label="Тип источника"
            value={event.source_type}
          />

          <DetailRow
            label="Идентификатор события"
            value={event.id}
            copyable
          />

          <DetailRow
            label="Идентификатор пользователя"
            value={event.user_id ?? 'Не указан'}
            copyable={Boolean(event.user_id)}
          />

          <DetailRow
            label="Request ID"
            value={event.request_id ?? 'Не указан'}
            copyable={Boolean(event.request_id)}
          />

          <DetailRow
            label="Trace ID"
            value={event.trace_id ?? 'Не указан'}
            copyable={Boolean(event.trace_id)}
          />
        </div>
      </Card>

      {/* Reason codes */}
      <Card className="gap-4 p-5 shadow-none">
        <div className="flex items-center gap-3">
          <div className="rounded-lg bg-amber-500/10 p-2.5 text-amber-400">
            <ShieldAlert className="size-5" />
          </div>

          <div>
            <h2 className="text-lg font-semibold">
              Причины решения
            </h2>

            <p className="text-sm text-muted-foreground">
              Коды причин, предоставленные системой безопасности
            </p>
          </div>
        </div>

        {security.reason_codes.length > 0 ? (
          <div className="space-y-2">
            {security.reason_codes.map((code, index) => (
              <div
                key={`${code}-${index}`}
                className="flex items-center gap-3 rounded-lg border border-border bg-background px-4 py-3"
              >
                <span className="size-2 shrink-0 rounded-full bg-amber-400" />

                <code className="break-all text-sm">
                  {code}
                </code>
              </div>
            ))}
          </div>
        ) : (
          <div className="rounded-lg border border-border bg-background p-4 text-sm text-muted-foreground">
            Коды причин отсутствуют.
          </div>
        )}

        <p className="text-xs leading-relaxed text-muted-foreground">
          Frontend отображает причины, оценку риска и решение,
          предоставленные системой безопасности, и не определяет
          их самостоятельно.
        </p>
      </Card>

      {/* Technical information */}
      <Card className="min-w-0 gap-4 p-5 shadow-none">
        <div className="flex items-center gap-3">
          <div className="rounded-lg bg-primary/10 p-2.5 text-primary">
            <Code2 className="size-5" />
          </div>

          <div>
            <h2 className="text-lg font-semibold">
              Технические данные
            </h2>

            <p className="text-sm text-muted-foreground">
              Структурированные данные события в формате JSON
            </p>
          </div>
        </div>

        <pre className="overflow-x-auto rounded-lg border border-border bg-background p-4 font-mono text-xs leading-relaxed text-primary">
          {JSON.stringify(event, isDemo ? undefined : (key,value)=>key==='title'?undefined:value, 2)}
        </pre>
      </Card>
    </div>
  )
}