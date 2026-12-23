import { useState } from 'react'
import { Eye, Plus, ShieldCheck } from 'lucide-react'

import { Button } from '@/components/ui/button'

import { useDemoProfile } from '@/features/auth/useDemoProfile'

import { PolicyStatsCards } from '@/features/policies/components/PolicyStatsCards'
import { PolicyFiltersBar } from '@/features/policies/components/PolicyFiltersBar'
import { PoliciesTable } from '@/features/policies/components/PoliciesTable'

import {
  PolicyFormDialog,
} from '@/features/policies/components/PolicyFormDialog'

import type {
  PolicyFormValues,
} from '@/features/policies/components/PolicyFormDialog'

import { DEFAULT_POLICY_FILTERS } from '@/features/policies/policies.constants'
import { MOCK_POLICIES } from '@/features/policies/policies.mock'
import { filterPolicies } from '@/features/policies/policies.utils'

import type {
  Policy,
  PolicyFilters,
  UpdatePolicy,
} from '@/features/policies/policies.types'

type DialogState =
  | { mode: 'create' }
  | { mode: 'edit'; policy: Policy }
  | null

export function PoliciesPage() {
  const { canManagePolicies } = useDemoProfile()

  const [policies, setPolicies] = useState<Policy[]>(
    () => [...MOCK_POLICIES],
  )

  const [filters, setFilters] = useState<PolicyFilters>({
    ...DEFAULT_POLICY_FILTERS,
  })

  const [dialog, setDialog] = useState<DialogState>(null)

  const [notice, setNotice] = useState('')

  // Сбрасываем черновик при потере прав, сохраняя список политик.
  if (!canManagePolicies && dialog) setDialog(null)

  const filteredPolicies = filterPolicies(
    policies,
    filters,
  )

  function handleCreate() {
    if (!canManagePolicies) return

    setNotice('')
    setDialog({ mode: 'create' })
  }

  function handleEdit(policy: Policy) {
    if (!canManagePolicies) return

    setNotice('')
    setDialog({ mode: 'edit', policy })
  }

  function handleSave(values: PolicyFormValues) {
    if (!canManagePolicies || !dialog) return

    if (dialog.mode === 'create') {
      const newPolicy: Policy = {
        ...values,
        id: crypto.randomUUID(),
        version: 1,
      }

      setPolicies((current) => [
        ...current,
        newPolicy,
      ])

      setNotice('Демонстрационная политика создана.')
    } else {
      const policyId = dialog.policy.id

      const payload: UpdatePolicy = {
        ...values,
        version: dialog.policy.version,
      }

      setPolicies((current) =>
        current.map((policy) =>
          policy.id === policyId
            ? {
                ...policy,
                ...payload,
                version: payload.version + 1,
              }
            : policy,
        ),
      )

      setNotice('Демонстрационная политика обновлена.')
    }

    setDialog(null)
  }

  return (
    <div className="space-y-6 p-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-3xl font-semibold tracking-tight">
            Политики безопасности
          </h1>

          <p className="mt-2 text-sm text-muted-foreground">
            Управление правилами безопасности корпоративных
            AI-приложений.
          </p>
        </div>

        {canManagePolicies ? (
          <Button onClick={handleCreate}>
            <Plus className="size-4" />
            Создать политику
          </Button>
        ) : (
          <div className="inline-flex shrink-0 items-center gap-2 rounded-lg border border-border bg-card px-3 py-2 text-xs text-muted-foreground">
            <Eye className="size-4" />
            Только просмотр
          </div>
        )}
      </div>

      <div className="flex items-center gap-2 rounded-lg border border-amber-400/20 bg-amber-400/5 px-4 py-3 text-sm text-amber-400">
        <span className="size-2 shrink-0 rounded-full bg-amber-400" />
        Отображаются демонстрационные данные. Backend не подключён.
      </div>

      {notice && (
        <div
          role="status"
          className="flex items-center gap-2 rounded-lg border border-green-400/20 bg-green-400/5 px-4 py-3 text-sm text-green-400"
        >
          <ShieldCheck className="size-4 shrink-0" />
          {notice}
        </div>
      )}

      <PolicyStatsCards policies={policies} />

      <PolicyFiltersBar
        filters={filters}
        onChange={setFilters}
      />

      <PoliciesTable
        policies={filteredPolicies}
        totalCount={policies.length}
        canManage={canManagePolicies}
        onEdit={handleEdit}
      />

      <p className="text-xs leading-relaxed text-muted-foreground">
        Политики определяют правила обработки угроз системой
        безопасности. Изменение политик доступно администратору.
        Frontend не выполняет проверки безопасности самостоятельно.
        Изменения в демонстрационном режиме временные.
      </p>

      {canManagePolicies && dialog && (
        <PolicyFormDialog
          key={
            dialog.mode === 'edit'
              ? dialog.policy.id
              : 'create'
          }
          policy={
            dialog.mode === 'edit'
              ? dialog.policy
              : undefined
          }
          onClose={() => setDialog(null)}
          onSave={handleSave}
        />
      )}
    </div>
  )
}