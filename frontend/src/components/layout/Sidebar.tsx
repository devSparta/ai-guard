
import { NavLink, useLocation } from 'react-router-dom'
import { ShieldCheck } from 'lucide-react'

import {
  Avatar,
  AvatarFallback,
} from '@/components/ui/avatar'

import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from '@/components/ui/tooltip'

import { cn } from '@/lib/utils'
import { navigationGroups } from './navigation'

interface SidebarProps {
  collapsed: boolean
  onNavigate?: () => void
}

export function Sidebar({
  collapsed,
  onNavigate,
}: SidebarProps) {
  const { pathname } = useLocation()

  return (
    <aside
      className={cn(
        'flex h-full shrink-0 flex-col',
        'border-r border-sidebar-border bg-sidebar',
        'text-sidebar-foreground',
        'transition-[width] duration-200',
        collapsed ? 'w-20' : 'w-[260px]',
      )}
    >
      {/* Логотип */}
      <div
        className={cn(
          'flex h-18 shrink-0 items-center gap-3',
          'border-b border-sidebar-border px-4',
          collapsed && 'justify-center px-0',
        )}
      >
        <div className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-primary/10 text-primary">
          <ShieldCheck size={24} strokeWidth={1.8} />
        </div>

        {!collapsed && (
          <div className="min-w-0">
            <div className="text-lg font-semibold tracking-tight text-foreground">
              AI Guard
            </div>

            <div className="text-[11px] text-muted-foreground">
              Платформа защиты AI
            </div>
          </div>
        )}
      </div>

      {/* Навигация */}
      <nav
        className={cn(
          'min-h-0 flex-1 overflow-y-auto py-5',
          collapsed
            ? 'space-y-5 px-2'
            : 'space-y-6 px-3',
        )}
        aria-label="Основная навигация"
      >
        {navigationGroups.map((group, groupIndex) => (
          <div key={group.title}>
            {collapsed ? (
              groupIndex > 0 && (
                <div className="mx-auto mb-4 w-9 border-t border-sidebar-border" />
              )
            ) : (
              <h2 className="mb-3 px-3 text-[10px] font-semibold tracking-widest text-muted-foreground uppercase">
                {group.title}
              </h2>
            )}

            <div
              className={cn(
                'flex flex-col',
                collapsed
                  ? 'items-center gap-2'
                  : 'gap-1',
              )}
            >
              {group.items.map((item) => {
                const Icon = item.icon

                const isActive =
                  pathname === item.path ||
                  pathname.startsWith(`${item.path}/`)

                const link = (
                  <NavLink
                    key={item.path}
                    to={item.path}
                    onClick={onNavigate}
                    aria-label={item.title}
                    className={cn(
                      'flex shrink-0 items-center rounded-lg',
                      'font-medium transition-colors',
                      'focus-visible:outline-none',
                      'focus-visible:ring-2 focus-visible:ring-primary/50',

                      collapsed
                        ? 'size-12 justify-center'
                        : 'min-h-11 w-full gap-3 px-3 text-[13px]',

                      isActive
                        ? 'bg-sidebar-accent text-sidebar-accent-foreground'
                        : 'text-sidebar-foreground hover:bg-sidebar-accent/60 hover:text-foreground',
                    )}
                  >
                    <Icon
                      size={collapsed ? 24 : 18}
                      strokeWidth={1.8}
                      className="shrink-0"
                      aria-hidden="true"
                    />

                    {!collapsed && (
                      <span>{item.title}</span>
                    )}
                  </NavLink>
                )

                if (collapsed) {
                  return (
                    <Tooltip key={item.path}>
                      <TooltipTrigger asChild>
                        {link}
                      </TooltipTrigger>

                      <TooltipContent
                        side="right"
                        sideOffset={12}
                      >
                        {item.title}
                      </TooltipContent>
                    </Tooltip>
                  )
                }

                return link
              })}
            </div>
          </div>
        ))}
      </nav>

      {/* Профиль */}
      <div
        className={cn(
          'flex h-18 shrink-0 items-center gap-3',
          'border-t border-sidebar-border p-4',
          collapsed && 'justify-center px-0',
        )}
      >
        <Avatar className="size-9 shrink-0">
          <AvatarFallback className="bg-primary/10 text-primary">
            А
          </AvatarFallback>
        </Avatar>

        {!collapsed && (
          <div className="min-w-0">
            <div className="text-sm font-medium text-foreground">
              Аналитик
            </div>

            <div className="text-xs text-muted-foreground">
              Демо-профиль
            </div>
          </div>
        )}
      </div>
    </aside>
  )
}
