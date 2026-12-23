import {
  ShieldCheck,
  Loader2,
} from 'lucide-react'

export function ChatLoadingIndicator() {
  return (
    <div
      role="status"
      aria-live="polite"
      className="flex min-w-0 items-start gap-3"
    >

      <div className="flex size-9 shrink-0 items-center justify-center rounded-xl bg-primary/10 text-primary">
        <ShieldCheck className="size-5" />
      </div>

      <div className="min-w-0 flex-1 space-y-2">

        <p className="text-[11px] text-muted-foreground">
          AI Guard
        </p>

        <div className="rounded-xl border border-border bg-card p-4">

          <div className="flex items-center gap-3">
            <Loader2 className="size-5 shrink-0 animate-spin text-primary motion-reduce:animate-none" />

            <div className="space-y-1">
              <p className="text-sm font-medium">
                Обработка запроса...
              </p>

              <p className="text-xs leading-relaxed text-muted-foreground">
                Ожидание демонстрационного
                результата проверки.
              </p>
            </div>
          </div>

        </div>

      </div>

    </div>
  )
}
