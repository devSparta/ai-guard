import { Notifications } from '@/features/notifications/Notifications'

import { Suspense, useState } from 'react'
import { Outlet } from 'react-router-dom'

import { Sidebar } from './Sidebar'
import { Header } from './Header'

export function AppLayout() {
  const [collapsed, setCollapsed] = useState(false)
  const [mobileOpen, setMobileOpen] = useState(false)

  function toggleSidebar() {
    if (window.matchMedia('(min-width: 768px)').matches) {
      setCollapsed((previous) => !previous)
    } else {
      setMobileOpen((previous) => !previous)
    }
  }

  return (
    <div className="flex h-dvh overflow-hidden bg-background">
      {/* Боковое меню на компьютере */}
      <div className="hidden shrink-0 md:block">
        <Sidebar collapsed={collapsed} />
      </div>

      {/* Боковое меню на мобильных устройствах */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 md:hidden">
          <button
            type="button"
            aria-label="Закрыть меню"
            className="absolute inset-0 bg-black/60"
            onClick={() => setMobileOpen(false)}
          />

          <div className="relative h-full w-fit shadow-2xl">
            <Sidebar
              collapsed={false}
              onNavigate={() => setMobileOpen(false)}
            />
          </div>
        </div>
      )}

      {/* Основная рабочая область */}
      <div className="flex min-w-0 flex-1 flex-col">
        <Header onToggleSidebar={toggleSidebar} />

        <main className="min-h-0 flex-1 overflow-y-auto">
          <Notifications>
            <Suspense
              fallback={
                <div role="status" className="p-6 text-sm text-muted-foreground">
                  Загрузка раздела…
                </div>
              }
            >
              <Outlet />
            </Suspense>
          </Notifications>
        </main>
      </div>
    </div>
  )
}
