import { useState } from 'react'
import { Plus, Pencil } from 'lucide-react'

import { Button } from '@/components/ui/button'
import { Label } from '@/components/ui/label'
import { Switch } from '@/components/ui/switch'

import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'

import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'

import {
  POLICY_CATEGORY_LABELS,
  POLICY_CATEGORY_DESCRIPTIONS,
  POLICY_DECISION_LABELS,
} from '../policies.constants'

import type {
  CreatePolicy,
  Policy,
  PolicyCategory,
  PolicyDecision,
} from '../policies.types'

export type PolicyFormValues = CreatePolicy

type PolicyFormDialogProps = {
  policy?: Policy
  demo: boolean
  saving: boolean
  error: string
  onClose: () => void
  onSave: (values: PolicyFormValues) => void
}

export function PolicyFormDialog({
  policy,
  demo, saving, error,
  onClose,
  onSave,
}: PolicyFormDialogProps) {
  const isEditing = Boolean(policy)

  const [category, setCategory] =
    useState<PolicyCategory | ''>(
      policy?.category ?? '',
    )

  const [decision, setDecision] =
    useState<PolicyDecision | ''>(
      policy?.decision ?? '',
    )

  const [enabled, setEnabled] =
    useState(policy?.enabled ?? true)

  const categories = Object.keys(
    POLICY_CATEGORY_LABELS,
  ) as PolicyCategory[]

  const decisions = Object.keys(
    POLICY_DECISION_LABELS,
  ) as PolicyDecision[]

  const hasChanges = !policy || category !== policy.category ||
    decision !== policy.decision || enabled !== policy.enabled

  const canSubmit = category !== '' && decision !== '' && hasChanges && !saving

  function handleSubmit(
    event: React.FormEvent<HTMLFormElement>,
  ) {
    event.preventDefault()

    if (!category || !decision || !canSubmit) {
      return
    }

    onSave({
      category,
      decision,
      enabled,
    })
  }

  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open) onClose()
      }}
    >
      <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-[520px]">
        <DialogHeader>
          <div className="mb-2 flex size-12 items-center justify-center rounded-xl bg-primary/10 text-primary">
            {isEditing ? (
              <Pencil className="size-6" />
            ) : (
              <Plus className="size-6" />
            )}
          </div>

          <DialogTitle className="text-xl">
            {isEditing
              ? 'Редактирование политики'
              : 'Создание политики'}
          </DialogTitle>

          <DialogDescription>
            {isEditing
              ? 'Измените параметры существующей политики безопасности.'
              : 'Настройте новое правило обработки угроз.'}
          </DialogDescription>
        </DialogHeader>

        <form
          onSubmit={handleSubmit}
          className="space-y-5"
        >
          <div className="space-y-2">
            <Label htmlFor="policy-category">
              Категория угрозы
            </Label>

            <Select
              disabled={saving}
              value={category}
              onValueChange={(value) =>
                setCategory(value as PolicyCategory)
              }
            >
              <SelectTrigger
                id="policy-category"
                className="w-full"
              >
                <SelectValue placeholder="Выберите категорию" />
              </SelectTrigger>

              <SelectContent>
                {categories.map((item) => (
                  <SelectItem
                    key={item}
                    value={item}
                  >
                    {POLICY_CATEGORY_LABELS[item]}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>

            {category && (
              <p className="text-xs leading-relaxed text-muted-foreground">
                {POLICY_CATEGORY_DESCRIPTIONS[category]}
              </p>
            )}
          </div>

          <div className="space-y-2">
            <Label htmlFor="policy-decision">
              Решение безопасности
            </Label>

            <Select
              disabled={saving}
              value={decision}
              onValueChange={(value) =>
                setDecision(value as PolicyDecision)
              }
            >
              <SelectTrigger
                id="policy-decision"
                className="w-full"
              >
                <SelectValue placeholder="Выберите решение" />
              </SelectTrigger>

              <SelectContent>
                {decisions.map((item) => (
                  <SelectItem
                    key={item}
                    value={item}
                  >
                    {POLICY_DECISION_LABELS[item]}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>

            <p className="text-xs text-muted-foreground">
              Действие системы безопасности при обработке угрозы.
            </p>
          </div>

          <div className="flex items-center justify-between gap-4 rounded-lg border border-border bg-muted/20 p-4">
            <div className="space-y-1">
              <Label htmlFor="policy-enabled">
                Активная политика
              </Label>

              <p className="text-xs text-muted-foreground">
                Включить правило обработки угроз.
              </p>
            </div>

            <Switch
              disabled={saving}
              id="policy-enabled"
              checked={enabled}
              onCheckedChange={setEnabled}
            />
          </div>

          {policy && (
            <div className="flex items-center justify-between rounded-lg border border-border px-4 py-3 text-sm">
              <span className="text-muted-foreground">
                Текущая версия
              </span>

              <span className="font-mono">
                v{policy.version}
              </span>
            </div>
          )}

          {demo && <div className="rounded-lg border border-amber-400/20 bg-amber-400/5 p-3 text-xs leading-relaxed text-amber-400">
            Демонстрационный режим. Изменения не
            отправляются на сервер и не влияют
            на реальные проверки безопасности.
          </div>}
          {error && <p role="alert" className="text-sm text-red-400">{error}</p>}

          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              disabled={saving}
              onClick={onClose}
            >
              Отмена
            </Button>

            <Button
              type="submit"
              disabled={!canSubmit}
            >
              {saving ? 'Сохранение…' : isEditing
                ? 'Сохранить изменения'
                : 'Создать политику'}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}