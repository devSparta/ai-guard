import {
  Navigate,
  Route,
  Routes,
} from 'react-router-dom'

import { AppLayout } from '@/components/layout/AppLayout'

import { ChatPage } from '@/pages/ChatPage'
import { PlaceholderPage } from '@/pages/PlaceholderPage'
import { DashboardPage } from '@/pages/DashboardPage'
import { SecurityEventsPage } from '@/pages/SecurityEventsPage'
import { SecurityEventDetailsPage } from '@/pages/SecurityEventDetailsPage'
import { PoliciesPage } from '@/pages/PoliciesPage'

import { DemoProfileProvider } from '@/features/auth/DemoProfileProvider'
import { RequireSecurityAccess } from '@/features/auth/RequireSecurityAccess'

function App() {
  return (
    <DemoProfileProvider>
      <Routes>
        <Route
          path="/login"
          element={
            <PlaceholderPage
              title="Авторизация"
              description="Вход в систему AI Guard"
            />
          }
        />

        <Route element={<AppLayout />}>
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
            element={
              <PlaceholderPage
                title="Документы"
                description="Управление документами для работы с AI"
              />
            }
          />

          <Route
            path="/approvals"
            element={
              <PlaceholderPage
                title="Согласования"
                description="Подтверждение и рассмотрение действий"
              />
            }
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
              element={
                <PlaceholderPage
                  title="Симулятор атак"
                  description="Тестирование механизмов безопасности"
                />
              }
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
      </Routes>
    </DemoProfileProvider>
  )
}

export default App