import { createContext, useContext } from 'react'
import type { Notice } from './queue'

export const NotifyContext = createContext<((notice: Notice) => void) | null>(null)

export function useNotify() {
  const notify = useContext(NotifyContext)
  if (!notify) throw new Error('Не найден провайдер уведомлений')
  return notify
}
