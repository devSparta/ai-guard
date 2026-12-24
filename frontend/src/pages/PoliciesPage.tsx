import { useAuth } from '@/features/auth/useAuth'
import { ApiError } from '@/api/client'
import { listPolicies, savePolicy, policyError } from '@/features/policies/policies.api'
import { useEffect, useRef, useState } from 'react'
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

} from '@/features/policies/policies.types'

type DialogState =
  | { mode: 'create' }
  | { mode: 'edit'; policy: Policy }
  | null

export function PoliciesPage() {
  const { user, isDemo } = useAuth()
  return <PolicyWorkspace key={isDemo ? 'demo' : user?.id} />
}

function PolicyWorkspace() {
  const { canManagePolicies } = useDemoProfile()
  const { api, isDemo } = useAuth()
  const [policies, setPolicies] = useState<Policy[]>(() => isDemo ? [...MOCK_POLICIES] : [])
  const [loading, setLoading] = useState(!isDemo)
  const [revision, setRevision] = useState(0)
  const [saving, setSaving] = useState(false)
  const lock = useRef(false)
  const [error, setError] = useState('')
  const [formError, setFormError] = useState('')

  function refresh() {
    setLoading(true)
    setError('')
    setRevision(n => n + 1)
  }

  useEffect(() => {
    if (!api) return
    const controller = new AbortController()
    const { signal } = controller
    listPolicies(api,signal).then(rows => {
      if (!signal.aborted) setPolicies(rows)
    }).catch(e => {
      if (!signal.aborted) setError(policyError(e))
    }).finally(() => {
      if (!signal.aborted) setLoading(false)
    })
    return () => controller.abort()
  }, [api,revision])

  const [filters, setFilters] = useState<PolicyFilters>({
    ...DEFAULT_POLICY_FILTERS,
  })

  const [dialog, setDialog] = useState<DialogState>(null)

  const [conflict, setConflict] = useState('')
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
    setConflict('')
    setFormError('')
    setDialog({ mode: 'create' })
  }

  function handleEdit(policy: Policy) {
    if (!canManagePolicies) return

    setNotice('')
    setConflict('')
    setFormError('')
    setDialog({ mode: 'edit', policy })
  }

  async function handleSave(values: PolicyFormValues) {
    if (!canManagePolicies || !dialog || lock.current || loading || error) return
    const current = dialog.mode === 'edit' ? dialog.policy : undefined
    lock.current = true
    setSaving(true)
    setFormError('')
    try {
      let saved: Policy
      if (api) {
        saved = await savePolicy(api,values,current)
      } else if (isDemo) {
        const changedRule = current && (values.category !== current.category || values.decision !== current.decision)
        saved = {
          ...values, id: current?.id ?? crypto.randomUUID(),
          version: current ? current.version + Number(changedRule) : 1,
        }
      } else return

      setPolicies(rows => rows.some(row => row.id === saved.id)
        ? rows.map(row => row.id === saved.id ? saved : row)
        : [...rows,saved])
      setNotice((isDemo ? 'Демо · ' : '') + (current ? 'Политика обновлена.' : 'Политика создана.') +
        ' Версия v' + saved.version)
      setDialog(null)
    } catch (e) {
      if (e instanceof ApiError && (e.status === 409 || e.status === 404)) {
        setDialog(null)
        setNotice('')
        setConflict(policyError(e))
        refresh()
      } else {
        setFormError(policyError(e))
      }
    } finally {
      lock.current = false
      setSaving(false)
    }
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
          <Button disabled={loading || saving || !!error} onClick={handleCreate}>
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

      {isDemo ? <div className="flex items-center gap-2 rounded-lg border border-amber-400/20 bg-amber-400/5 px-4 py-3 text-sm text-amber-400">
        <span className="size-2 shrink-0 rounded-full bg-amber-400" />
        Отображаются демонстрационные данные. Backend не подключён.
      </div> : <div className="flex items-center justify-between gap-3">
        <span role="status" className="text-sm text-muted-foreground">
          {loading ? 'Загрузка политик…' : error ? 'Список недоступен' : 'Последние версии правил'}
        </span>
        <Button variant="outline" disabled={loading || saving} onClick={() => { setNotice(''); refresh() }}>
          Обновить
        </Button>
      </div>}
      {conflict && <p role="alert" className="text-sm text-amber-400">{conflict}</p>}
      {error && <p role="alert" className="text-sm text-red-400">{error}</p>}

      {notice && (
        <div
          role="status"
          className="flex items-center gap-2 rounded-lg border border-green-400/20 bg-green-400/5 px-4 py-3 text-sm text-green-400"
        >
          <ShieldCheck className="size-4 shrink-0" />
          {notice}
        </div>
      )}

      {!loading && !error && <>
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
      </>}

      <p className="text-xs leading-relaxed text-muted-foreground">
        Политики определяют правила обработки угроз системой
        безопасности. Изменение политик доступно администратору.
        Frontend не выполняет проверки безопасности самостоятельно.
        {isDemo ? 'Изменения в демо-режиме временные.' : 'Чтобы приостановить действие правила, отключите его в форме редактирования.'}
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
          saving={saving}
          error={formError}
          demo={isDemo}
          onClose={() => { if (!lock.current) setDialog(null) }}
          onSave={handleSave}
        />
      )}
    </div>
  )
}