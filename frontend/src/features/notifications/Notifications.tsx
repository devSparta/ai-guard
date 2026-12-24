import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react'
import { CircleCheck, CircleAlert, TriangleAlert, X } from 'lucide-react'
import { useAuth } from '../auth/useAuth'
import { useDemoProfile } from '../auth/useDemoProfile'
import { NotifyContext } from './useNotify'
import { duration, enqueue, type Entry, type Notice } from './queue'

const appearance = {
  success: { icon: CircleCheck, color: 'text-emerald-400', label: 'Готово' },
  warning: { icon: TriangleAlert, color: 'text-amber-400', label: 'Обратите внимание' },
  error: { icon: CircleAlert, color: 'text-red-400', label: 'Ошибка' },
}

function Toast({ item, dismiss }: { item: Entry; dismiss: (id: number) => void }) {
  const [hover, setHover] = useState(false)
  const [focus, setFocus] = useState(false)
  const { icon: Icon, color, label } = appearance[item.type]

  useEffect(() => {
    if (hover || focus) return
    const timer = window.setTimeout(() => dismiss(item.id), duration(item.type))
    return () => window.clearTimeout(timer)
  }, [item, dismiss, hover, focus])

  return (
    <div
      onMouseEnter={() => setHover(true)}
      onMouseLeave={() => setHover(false)}
      onFocus={() => setFocus(true)}
      onBlur={() => setFocus(false)}
      className="pointer-events-auto flex items-start gap-3 rounded-xl border bg-card p-4 shadow-xl shadow-black/30 motion-safe:animate-in motion-safe:slide-in-from-top-2"
    >
      <Icon aria-hidden className={'mt-0.5 size-5 shrink-0 ' + color} />
      <div className="min-w-0 flex-1 text-sm" role={item.type === 'success' ? 'status' : 'alert'} aria-atomic="true">
        <p className={'font-semibold ' + color}>{label}</p>
        <p className="mt-1 wrap-anywhere leading-relaxed">{item.message}</p>
      </div>
      <button
        type="button"
        aria-label="Закрыть уведомление"
        className="-m-1 rounded-md p-1.5 text-muted-foreground hover:bg-muted hover:text-foreground focus-visible:ring-2 focus-visible:ring-primary"
        onClick={() => dismiss(item.id)}
        onKeyDown={event => { if (event.key === 'Escape') dismiss(item.id) }}
      >
        <X className="size-4" />
      </button>
    </div>
  )
}

export function Notifications({ children }: { children: ReactNode }) {
  const { user } = useAuth()
  const { role } = useDemoProfile()
  const owner = user?.id ?? role
  const [queue, setQueue] = useState<{ owner: string; items: Entry[] }>({ owner, items: [] })
  const sequence = useRef(0)
  if (queue.owner !== owner) setQueue({ owner, items: [] })

  const notify = useCallback((notice: Notice) => {
    const entry = { ...notice, id: ++sequence.current }
    setQueue(old => old.owner === owner ? { owner, items: enqueue(old.items, entry) } : old)
  }, [owner])
  const dismiss = useCallback((id: number) => {
    setQueue(old => ({ ...old, items: old.items.filter(item => item.id !== id) }))
  }, [])

  return (
    <NotifyContext.Provider value={notify}>
      {children}
      <aside aria-label="Уведомления" className="pointer-events-none fixed inset-x-3 top-3 z-40 flex flex-col gap-2 sm:inset-x-auto sm:left-1/2 sm:-translate-x-1/2 sm:w-96">
        {queue.items.map(item => <Toast key={item.id} item={item} dismiss={dismiss} />)}
      </aside>
    </NotifyContext.Provider>
  )
}
