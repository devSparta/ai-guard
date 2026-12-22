import {
  MessageSquare,
  FileText,
  ClipboardCheck,
  LayoutDashboard,
  ShieldAlert,
  Shield,
  FlaskConical,
} from 'lucide-react'

export const navigationGroups = [
  {
    title: 'Рабочая область',
    requiresSecurityAccess: false,
    items: [
      {
        title: 'AI-чат',
        path: '/chat',
        icon: MessageSquare,
      },
      {
        title: 'Документы',
        path: '/documents',
        icon: FileText,
      },
      {
        title: 'Согласования',
        path: '/approvals',
        icon: ClipboardCheck,
      },
    ],
  },
  {
    title: 'Безопасность',
    requiresSecurityAccess: true,
    items: [
      {
        title: 'Обзор безопасности',
        path: '/security/dashboard',
        icon: LayoutDashboard,
      },
      {
        title: 'События безопасности',
        path: '/security/events',
        icon: ShieldAlert,
      },
      {
        title: 'Политики',
        path: '/policies',
        icon: Shield,
      },
      {
        title: 'Симулятор атак',
        path: '/simulator',
        icon: FlaskConical,
      },
    ],
  },
]