import {
  FlaskConical,
  LoaderCircle,
} from 'lucide-react'

interface SimulationEmptyStateProps {
  isLoading: boolean
}

export function SimulationEmptyState({
  isLoading,
}: SimulationEmptyStateProps) {
  const Icon = isLoading
    ? LoaderCircle
    : FlaskConical

  return (
    <section
      aria-busy={isLoading}
      className="rounded-xl border bg-card"
    >
      <div className="border-b p-5">
        <h2 className="text-lg font-semibold">
          Результат проверки
        </h2>

        <p className="mt-1 text-sm text-muted-foreground">
          Решение системы безопасности
          и технические данные.
        </p>
      </div>

      <div
        role="status"
        className="flex min-h-[360px] flex-col items-center justify-center gap-5 p-8 text-center"
      >
        <div className="flex size-20 items-center justify-center rounded-2xl border border-primary/10 bg-primary/5 text-primary">
          <Icon
            className={
              isLoading
                ? 'size-9 animate-spin'
                : 'size-9'
            }
          />
        </div>

        <div className="max-w-xs space-y-2">
          <h3 className="text-base font-semibold">
            {isLoading
              ? 'Выполняется проверка'
              : 'Ожидание проверки'}
          </h3>

          <p className="text-sm leading-relaxed text-muted-foreground">
            {isLoading
              ? 'Ожидаем демонстрационный результат проверки.'
              : 'Выберите готовый сценарий или введите текст и нажмите «Запустить проверку».'}
          </p>
        </div>
      </div>
    </section>
  )
}
