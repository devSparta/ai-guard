
import { Construction } from 'lucide-react'

interface PlaceholderPageProps {
  title: string
  description: string
}

export function PlaceholderPage({
  title,
  description,
}: PlaceholderPageProps) {
  return (
    <div className="mx-auto max-w-7xl p-6 md:p-8">
      <h1 className="text-3xl font-semibold tracking-tight">
        {title}
      </h1>

      <p className="mt-2 text-sm text-muted-foreground">
        {description}
      </p>

      <div className="mt-8 flex min-h-80 flex-col items-center justify-center rounded-xl border border-dashed border-border bg-card/40 p-6 text-center">
        <div className="mb-4 flex size-14 items-center justify-center rounded-xl bg-primary/10 text-primary">
          <Construction size={28} />
        </div>

        <h2 className="text-lg font-medium">
          Раздел в разработке
        </h2>

        <p className="mt-2 max-w-sm text-sm text-muted-foreground">
          Функциональность этого раздела будет добавлена
          на следующих этапах разработки AI Guard.
        </p>
      </div>
    </div>
  )
}
