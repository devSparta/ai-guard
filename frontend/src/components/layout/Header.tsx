import { useAuth } from '@/features/auth/useAuth'

import { useLocation } from 'react-router-dom'
import { PanelLeft } from 'lucide-react'

import { Button } from '@/components/ui/button'
import { navigationGroups } from './navigation'

interface HeaderProps {
  onToggleSidebar: () => void
}

export function Header({
  onToggleSidebar,
}: HeaderProps) {
  const { isDemo } = useAuth()
  const { pathname } = useLocation()

  const currentPage = navigationGroups
    .flatMap((group) => group.items)
    .find(
      (item) =>
        pathname === item.path ||
        pathname.startsWith(`${item.path}/`),
    )

  return (
    <header className="flex h-18 shrink-0 items-center justify-between gap-3 border-b border-border bg-background px-4 md:px-6">
      <div className="flex min-w-0 items-center gap-3">
        <Button
          variant="ghost"
          size="icon"
          onClick={onToggleSidebar}
          aria-label="Переключить боковое меню"
          className="shrink-0 text-muted-foreground"
        >
          <PanelLeft size={20} />
        </Button>

        <div className="h-6 w-px bg-border" />

        <span className="truncate text-sm font-medium">
          {currentPage?.title ?? 'AI Guard'}
        </span>
      </div>

      <div className="flex shrink-0 items-center gap-2 text-xs text-warning">
        <span className="size-2 rounded-full bg-warning" />
        <span>{isDemo ? 'Демо-режим' : pathname === '/simulator' ? 'Симулятор · API' : pathname === '/security/dashboard' ? 'Обзор · API' : pathname.startsWith('/security/events') ? 'События · API' : pathname.startsWith('/chat') ? 'Чат · API' : pathname === '/policies' ? 'Политики · API' : pathname === '/approvals' ? 'Согласования · API' : pathname === '/documents' ? 'Документы · API' : 'Вход через API · Данные демо'}</span>
      </div>
    </header>
  )
}
