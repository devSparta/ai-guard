import {
  Check,
  ChevronsUpDown,
  LogOut,
  Shield,
  ShieldCheck,
  UserRound,
} from 'lucide-react'

import {
  Avatar,
  AvatarFallback,
} from '@/components/ui/avatar'

import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'

import {
  DEMO_ROLES,
  ROLE_LABELS,
} from '@/features/auth/demo-profile.context'

import { useDemoProfile } from '@/features/auth/useDemoProfile'
import { cn } from '@/lib/utils'
import { useAuth } from '@/features/auth/useAuth'

interface SidebarProfileProps {
  collapsed: boolean
}

const ROLE_ICONS = {
  USER: UserRound,
  SECURITY_ANALYST: Shield,
  ADMIN: ShieldCheck,
}

export function SidebarProfile({
  collapsed,
}: SidebarProfileProps) {
  const { role, setRole } = useDemoProfile()
  const { logout, user } = useAuth()

  return (
    <div
      className={cn(
        'flex h-18 shrink-0 items-center',
        'border-t border-sidebar-border',
        collapsed ? 'justify-center px-2' : 'px-3',
      )}
    >
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <button
            type="button"
            aria-label={user ? 'Профиль пользователя' : 'Выбрать демонстрационную роль'}
            title={user ? 'Профиль пользователя' : 'Выбрать демонстрационную роль'}
            className={cn(
              'flex items-center rounded-lg',
              'transition-colors',
              'hover:bg-sidebar-accent/60',
              'focus-visible:outline-none',
              'focus-visible:ring-2',
              'focus-visible:ring-primary/50',
              collapsed
                ? 'size-12 justify-center'
                : 'w-full gap-3 p-2 text-left',
            )}
          >
            <Avatar className="size-9 shrink-0">
              <AvatarFallback className="bg-primary/10 text-primary">
                {ROLE_LABELS[role].charAt(0)}
              </AvatarFallback>
            </Avatar>

            {!collapsed && (
              <>
                <div className="min-w-0 flex-1">
                  <div className="truncate text-sm font-medium text-foreground">
                    {ROLE_LABELS[role]}
                  </div>

                  <div className="truncate text-xs text-muted-foreground">
                    {user?.email ?? 'Демо-профиль'}
                  </div>
                </div>

                <ChevronsUpDown
                  size={16}
                  className="shrink-0 text-muted-foreground"
                />
              </>
            )}
          </button>
        </DropdownMenuTrigger>

        <DropdownMenuContent
          side={collapsed ? 'right' : 'top'}
          align="start"
          sideOffset={8}
          className="w-60"
        >
          {user ? (
            <DropdownMenuLabel className="break-words">
              {user.email}
              <div className="text-xs text-muted-foreground">
                {user.roles.map(item => ROLE_LABELS[item]).join(', ')}
              </div>
            </DropdownMenuLabel>
          ) : <>
          <DropdownMenuLabel>
            Демонстрационная роль
          </DropdownMenuLabel>

          <DropdownMenuSeparator />

          {DEMO_ROLES.map((item) => {
            const Icon = ROLE_ICONS[item]

            return (
              <DropdownMenuItem
                key={item}
                onSelect={() => setRole(item)}
                className="cursor-pointer gap-3 py-2.5"
              >
                <Icon size={16} />

                <span className="flex-1">
                  {ROLE_LABELS[item]}
                </span>

                {role === item && (
                  <Check
                    size={16}
                    className="text-primary"
                  />
                )}
              </DropdownMenuItem>
            )
          })}

          <DropdownMenuSeparator />

          <div className="px-2 py-2 text-[11px] leading-relaxed text-muted-foreground">
            Переключение ролей доступно только
            в демонстрационном режиме.
          </div>
          </>}
          <DropdownMenuSeparator />
            <DropdownMenuItem
            onSelect={logout}
            className="cursor-pointer gap-3 py-2.5 text-destructive focus:text-destructive">
            <LogOut size={16} />

            <span>
                Выйти из системы
            </span>
            </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
    </div>
  )
}