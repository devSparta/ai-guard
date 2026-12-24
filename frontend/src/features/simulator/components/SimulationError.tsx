import {
  CircleAlert,
  RotateCcw,
} from 'lucide-react'

import { Button } from '@/components/ui/button'

interface SimulationErrorProps {
  message: string
  onRetry: () => void
}

export function SimulationError({
  message,
  onRetry,
}: SimulationErrorProps) {
  return (
    <section className="rounded-xl border bg-card">
      <div className="border-b p-5">
        <h2 className="text-lg font-semibold">
          Результат проверки
        </h2>

        <p className="mt-1 text-sm text-muted-foreground">
          Не удалось получить результат.
        </p>
      </div>

      <div className="flex min-h-[360px] flex-col items-center justify-center gap-5 p-6 text-center">
        <div className="flex size-20 items-center justify-center rounded-2xl border border-red-500/15 bg-red-500/5 text-red-400">
          <CircleAlert className="size-9" />
        </div>

        <div className="space-y-2">
          <h3 className="text-base font-semibold">
            Не удалось выполнить проверку
          </h3>

          <p className="text-sm text-muted-foreground">
            Результат безопасности не получен.
          </p>
        </div>

        <div
          role="alert"
          className="w-full break-words rounded-lg border border-red-500/20 bg-red-500/5 p-4 text-sm leading-relaxed text-red-400"
        >
          {message}
        </div>

        <Button
          type="button"
          variant="outline"
          onClick={onRetry}
        >
          <RotateCcw className="size-4" />
          Повторить проверку
        </Button>
      </div>
    </section>
  )
}
