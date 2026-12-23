import {
  Navigate,
  Route,
  Routes,
} from 'react-router-dom'

import { AppLayout } from '@/components/layout/AppLayout'

import { LoginPage } from '@/pages/LoginPage'
import { ChatPage } from '@/pages/ChatPage'
import { PlaceholderPage } from '@/pages/PlaceholderPage'
import { DashboardPage } from '@/pages/DashboardPage'
import { SecurityEventsPage } from '@/pages/SecurityEventsPage'
import { SecurityEventDetailsPage } from '@/pages/SecurityEventDetailsPage'
import { PoliciesPage } from '@/pages/PoliciesPage'
import { DocumentsPage } from '@/pages/DocumentsPage'
import { ApprovalsPage } from '@/pages/ApprovalsPage'
import { SimulatorPage } from '@/pages/SimulatorPage'
import { ChatProvider } from '@/features/chat/ChatProvider'

import { AuthProvider } from '@/features/auth/AuthProvider'
import { RequireAuth } from '@/features/auth/RequireAuth'
import { DemoProfileProvider } from '@/features/auth/DemoProfileProvider'
import { RequireSecurityAccess } from '@/features/auth/RequireSecurityAccess'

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
