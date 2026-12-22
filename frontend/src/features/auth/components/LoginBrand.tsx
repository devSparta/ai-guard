import {
  Activity,
  LockKeyhole,
  ShieldCheck,
} from 'lucide-react'

const FEATURES = [
  {
    icon: ShieldCheck,
    title: 'Контроль угроз',
    description:
      'Обнаружение потенциально опасных запросов.',
  },
  {
    icon: LockKeyhole,
    title: 'Защита корпоративных данных',
    description:
      'Контроль передачи конфиденциальной информации.',
  },
  {
    icon: Activity,
    title: 'Мониторинг безопасности',
    description:
      'События, политики и согласования.',
  },
]

export function LoginBrand() {
  return (
    <section className="relative flex min-w-0 flex-col justify-center overflow-hidden px-4 py-6 lg:px-6">
      <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_center,rgba(45,212,191,0.06),transparent_70%)]" />

      <div className="relative mx-auto w-full max-w-lg">
        <div className="flex items-center gap-3">
          <div className="flex size-12 items-center justify-center rounded-xl border border-primary/20 bg-primary/10">
            <ShieldCheck className="size-7 text-primary" />
          </div>

          <div>
            <div className="text-xl font-semibold tracking-tight">
              AI Guard
            </div>

            <div className="text-xs text-muted-foreground">
              Платформа защиты AI
            </div>
          </div>
        </div>

        <div
          aria-hidden="true"
          className="relative mx-auto my-6 flex size-40 items-center justify-center"
        >
          <div className="absolute inset-0 rounded-full border border-primary/10" />

          <div className="absolute inset-4 rounded-full border border-dashed border-primary/20" />

          <div className="absolute inset-8 rounded-full border border-primary/20" />

          <div className="absolute inset-10 rounded-full bg-primary/5 blur-xl" />

          <div className="relative flex size-20 items-center justify-center rounded-3xl border border-primary/25 bg-primary/10">
            <ShieldCheck
              className="size-11 text-primary"
              strokeWidth={1.4}
            />
          </div>

          <div className="absolute left-0 top-1/2 size-2 -translate-y-1/2 rounded-full bg-primary/60" />

          <div className="absolute right-0 top-1/2 size-2 -translate-y-1/2 rounded-full bg-primary/60" />

          <div className="absolute left-1/2 top-0 size-2 -translate-x-1/2 rounded-full bg-primary/60" />

          <div className="absolute bottom-0 left-1/2 size-2 -translate-x-1/2 rounded-full bg-primary/60" />
        </div>

        <h1 className="text-3xl font-semibold leading-tight tracking-tight">
          Безопасность корпоративного AI
        </h1>

        <p className="mt-4 text-sm leading-relaxed text-muted-foreground">
          Единая платформа контроля взаимодействия
          с языковыми моделями и AI-агентами.
        </p>

        <div className="mt-6 space-y-3">
          {FEATURES.map((feature) => {
            const Icon = feature.icon

            return (
              <div
                key={feature.title}
                className="flex items-start gap-3"
              >
                <div className="flex size-10 shrink-0 items-center justify-center rounded-lg border border-primary/10 bg-primary/5">
                  <Icon className="size-5 text-primary" />
                </div>

                <div>
                  <p className="text-sm font-medium">
                    {feature.title}
                  </p>

                  <p className="mt-1 text-xs leading-relaxed text-muted-foreground">
                    {feature.description}
                  </p>
                </div>
              </div>
            )
          })}
        </div>
      </div>
    </section>
  )
}
