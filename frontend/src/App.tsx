import { lazy } from 'react'
import {
  Navigate,
  Route,
  Routes,
} from 'react-router-dom'

import { AppLayout } from '@/components/layout/AppLayout'

import { LoginPage } from '@/pages/LoginPage'
import { PlaceholderPage } from '@/pages/PlaceholderPage'
import { ChatProvider } from '@/features/chat/ChatProvider'

import { AuthProvider } from '@/features/auth/AuthProvider'
import { RequireAuth } from '@/features/auth/RequireAuth'
import { DemoProfileProvider } from '@/features/auth/DemoProfileProvider'
import { RequireSecurityAccess } from '@/features/auth/RequireSecurityAccess'

const ChatPage = lazy(() =>
  import('@/pages/ChatPage').then((module) => ({ default: module.ChatPage })),
)
const DashboardPage = lazy(() =>
  import('@/pages/DashboardPage').then((module) => ({ default: module.DashboardPage })),
)
const SecurityEventsPage = lazy(() =>
  import('@/pages/SecurityEventsPage').then((module) => ({ default: module.SecurityEventsPage })),
)
const SecurityEventDetailsPage = lazy(() =>
  import('@/pages/SecurityEventDetailsPage').then((module) => ({ default: module.SecurityEventDetailsPage })),
)
const PoliciesPage = lazy(() =>
  import('@/pages/PoliciesPage').then((module) => ({ default: module.PoliciesPage })),
)
const DocumentsPage = lazy(() =>
  import('@/pages/DocumentsPage').then((module) => ({ default: module.DocumentsPage })),
)
const ApprovalsPage = lazy(() =>
  import('@/pages/ApprovalsPage').then((module) => ({ default: module.ApprovalsPage })),
)
const SimulatorPage = lazy(() =>
  import('@/pages/SimulatorPage').then((module) => ({ default: module.SimulatorPage })),
)

function App() {
  return (
    <AuthProvider>
      <DemoProfileProvider>
        <Routes>
          {/* Публичный маршрут */}

          <Route
            path="/login"
            element={<LoginPage />}
          />

          {/* Проверка активной сессии */}

          <Route element={<RequireAuth />}>
            <Route element={
                            <ChatProvider>
                              <AppLayout />
                            </ChatProvider>
                          }>
              <Route
                index
                element={<Navigate to="/chat" replace />}
              />

              {/* Рабочая область */}

              <Route
                path="/chat"
                element={<ChatPage />}
              />

              <Route
                path="/chat/:sessionId"
                element={<ChatPage />}
              />

              <Route
                path="/documents"
                element={<DocumentsPage />}
              />

              <Route
                path="/approvals"
                element={<ApprovalsPage />}
              />

              {/* Раздел безопасности */}

              <Route element={<RequireSecurityAccess />}>
                <Route
                  path="/security/dashboard"
                  element={<DashboardPage />}
                />

                <Route
                  path="/security/events"
                  element={<SecurityEventsPage />}
                />

                <Route
                  path="/security/events/:eventId"
                  element={<SecurityEventDetailsPage />}
                />

                <Route
                  path="/policies"
                  element={<PoliciesPage />}
                />

                <Route
                  path="/simulator"
                  element={<SimulatorPage />}
                />
              </Route>

              {/* Неизвестный маршрут */}

              <Route
                path="*"
                element={
                  <PlaceholderPage
                    title="Страница не найдена"
                    description="Выберите нужный раздел в боковом меню"
                  />
                }
              />
            </Route>
          </Route>
        </Routes>
      </DemoProfileProvider>
    </AuthProvider>
  )
}

export default App
