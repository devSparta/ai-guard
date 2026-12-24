import {
  AlertCircle,
  RotateCcw,
} from 'lucide-react'

import { Button } from '@/components/ui/button'

interface ChatErrorProps {
  error: string
  onRetry: () => void
  disabled?: boolean
}

export function ChatError({
  error,
  onRetry,
  disabled = false,
}: ChatErrorProps) {
  return (
    <div className="flex min-w-0 items-start gap-3">

      <div className="flex size-9 shrink-0 items-center justify-center rounded-xl bg-red-400/10 text-red-400">
        <AlertCircle className="size-5" />
      </div>

      <div
        role="alert"
        className="min-w-0 flex-1 space-y-3 rounded-xl border border-red-400/25 bg-red-400/5 p-4"
      >

        <h3 className="text-sm font-medium text-red-400">
          Не удалось отправить сообщение
        </h3>

        <p className="whitespace-pre-wrap wrap-break-word text-sm leading-relaxed text-muted-foreground">
          {error}
        </p>

        <Button
          type="button"
          variant="outline"
          size="sm"
          disabled={disabled}
          onClick={onRetry}
        >
          <RotateCcw className="size-4" />

          Повторить отправку
        </Button>

      </div>
    </div>
  )
}
