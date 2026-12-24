import { Pencil, SearchX, Shield } from 'lucide-react'

import { Button } from '@/components/ui/button'
import { DecisionBadge } from '@/components/security/DecisionBadge'

import {
  POLICY_CATEGORY_LABELS,
  POLICY_CATEGORY_DESCRIPTIONS,
} from '../policies.constants'

import type { Policy } from '../policies.types'

type PoliciesTableProps = {
  policies: Policy[]
  totalCount: number
  canManage?: boolean
  onEdit?: (policy: Policy) => void
}

export function PoliciesTable({
  policies,
  totalCount,
  canManage = false,
  onEdit,
}: PoliciesTableProps) {
  return (
    <section className="overflow-hidden rounded-xl border border-border bg-card">
      <div className="border-b border-border p-5">
        <h2 className="text-lg font-semibold">
          Политики безопасности
        </h2>

        <p className="mt-1 text-sm text-muted-foreground">
          Настроенные правила обработки угроз
        </p>
      </div>

      <div className="overflow-x-auto">
        <table className="w-full text-left text-sm">
          <thead className="border-b border-border bg-muted/30 text-xs text-muted-foreground">
            <tr>
              <th className="px-5 py-4 font-medium">
                Категория угрозы
              </th>

              <th className="px-5 py-4 font-medium">
                Решение
              </th>

              <th className="px-5 py-4 font-medium">
                Статус
              </th>

              <th className="px-5 py-4 font-medium">
                Версия
              </th>

              {canManage && (
                <th className="px-5 py-4 text-right font-medium">
                  Действия
                </th>
              )}
            </tr>
          </thead>

          <tbody>
            {policies.map((policy) => (
              <tr
                key={policy.id}
                className="border-b border-border transition-colors last:border-b-0 hover:bg-muted/20"
              >
                <td className="px-5 py-5">
                  <div className="flex items-center gap-3">
                    <div className="flex size-10 shrink-0 items-center justify-center rounded-lg bg-teal-400/10 text-teal-400">
                      <Shield className="size-5" />
                    </div>

                    <div>
                      <div className="font-medium">
                        {POLICY_CATEGORY_LABELS[policy.category]}
                      </div>

                      <div className="mt-1 text-xs text-muted-foreground">
                        {POLICY_CATEGORY_DESCRIPTIONS[policy.category]}
                      </div>
                    </div>
                  </div>
                </td>

                <td className="whitespace-nowrap px-5 py-5">
                  <DecisionBadge decision={policy.decision} />
                </td>

                <td className="whitespace-nowrap px-5 py-5">
                  <span
                    className={`inline-flex items-center gap-1.5 rounded-md border px-2 py-1 text-xs font-medium ${
                      policy.enabled
                        ? 'border-green-400/15 bg-green-400/10 text-green-400'
                        : 'border-slate-400/15 bg-slate-400/10 text-slate-400'
                    }`}
                  >
                    <span className="size-1.5 rounded-full bg-current" />

                    {policy.enabled
                      ? 'Активна'
                      : 'Неактивна'}
                  </span>
                </td>

                <td className="px-5 py-5 font-mono text-muted-foreground">
                  v{policy.version}
                </td>

                {canManage && (
                  <td className="px-5 py-5 text-right">
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      disabled={!onEdit}
                      onClick={() => onEdit?.(policy)}
                      aria-label={`Редактировать: ${POLICY_CATEGORY_LABELS[policy.category]}`}
                      title="Редактировать политику"
                    >
                      <Pencil className="size-4" />
                    </Button>
                  </td>
                )}
              </tr>
            ))}

            {policies.length === 0 && (
              <tr>
                <td colSpan={canManage ? 5 : 4}>
                  <div className="flex flex-col items-center justify-center px-6 py-16 text-center">
                    <div className="mb-4 flex size-14 items-center justify-center rounded-xl bg-muted">
                      <SearchX className="size-6 text-muted-foreground" />
                    </div>

                    <h3 className="font-semibold">
                      Политики не найдены
                    </h3>

                    <p className="mt-2 text-sm text-muted-foreground">
                      Попробуйте изменить параметры поиска
                      или сбросить фильтры.
                    </p>
                  </div>
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      <div className="border-t border-border px-5 py-4 text-xs text-muted-foreground">
        Показано политик: {policies.length} из {totalCount}
      </div>
    </section>
  )
}