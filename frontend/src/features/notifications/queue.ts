export type Notice = {
  type: 'success' | 'error' | 'warning'
  message: string
}
export type Entry = Notice & { id: number }

export function enqueue(items: Entry[], next: Entry) {
  const rest = items.filter(item =>
    item.message !== next.message || item.type !== next.type,
  )
  return [next, ...rest].slice(0, 3)
}

export function duration(type: Notice['type']) {
  return type === 'success' ? 5000 : 10000
}
