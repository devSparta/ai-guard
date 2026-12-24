import { useCallback, useEffect, useRef, useState } from 'react'
import type { ChatDocument } from '../chat.types'
import { CHAT_MAX_DOCUMENTS } from '../chat.constants'
import { useAuth } from '@/features/auth/useAuth'
import { listDocuments, mergeDocuments, documentError } from '@/features/documents/documents.api'
import { Dialog, DialogContent, DialogTitle, DialogDescription } from '@/components/ui/dialog'
import { Button } from '@/components/ui/button'

export function ChatDocuments({ selected, onSave, onClose }: {
  selected: ChatDocument[]
  onSave: (rows: ChatDocument[]) => void
  onClose: () => void
}) {
  const { api } = useAuth()
  const [items, setItems] = useState<ChatDocument[]>([])
  const [choice, setChoice] = useState(selected)
  const [next, setNext] = useState<number | null>(0)
  const [busy, setBusy] = useState(true)
  const [error, setError] = useState('')
  const controller = useRef<AbortController | null>(null)
  const load = useCallback(async (offset: number) => {
    if (!api) return
    controller.current?.abort()
    const current = new AbortController()
    controller.current = current
    setBusy(true)
    setError('')
    try {
      const result = await listDocuments(api, offset, current.signal)
      if (current.signal.aborted) return
      setItems(old => mergeDocuments(old, result.items))
      setNext(result.next)
    } catch (e) {
      if (!current.signal.aborted) setError(documentError(e))
    } finally {
      if (!current.signal.aborted) setBusy(false)
    }
  }, [api])
  useEffect(() => {
    const timer = setTimeout(() => void load(0), 0)
    return () => { clearTimeout(timer); controller.current?.abort() }
  }, [load])
  return (
    <Dialog open onOpenChange={open => { if (!open) onClose() }}>
      <DialogContent>
        <DialogTitle>Прикрепить документы</DialogTitle>
        <DialogDescription>Выбрано {choice.length} из {CHAT_MAX_DOCUMENTS}. Документы будут доступны для текущего запроса.</DialogDescription>
        <div className="max-h-[45vh] space-y-1 overflow-y-auto">
          {items.map(item => {
            const checked = choice.some(d => d.id === item.id)
            return <label key={item.id} className="flex items-center gap-3 rounded-lg p-3 text-sm hover:bg-muted">
              <input type="checkbox" checked={checked} disabled={!checked && choice.length >= CHAT_MAX_DOCUMENTS}
                onChange={() => setChoice(checked ? choice.filter(d => d.id !== item.id) : [...choice, item])} />
              <span className="break-all">{item.name}</span>
            </label>
          })}
          {busy && <p role="status">Загрузка…</p>}
          {error && <p role="alert">{error}</p>}
          {!busy && !error && !items.length && <p>Добавьте текст в разделе «Документы».</p>}
          {!busy && next !== null && <Button variant="outline" onClick={() => void load(next)}>{error ? 'Повторить' : 'Загрузить ещё'}</Button>}
        </div>
        <div className="flex justify-end gap-2">
          <Button variant="outline" onClick={onClose}>Отмена</Button>
          <Button onClick={() => onSave(choice)}>Применить</Button>
        </div>
      </DialogContent>
    </Dialog>
  )
}
