
import {
  Navigate,
  Route,
  Routes,
} from 'react-router-dom'

import { AppLayout } from '@/components/layout/AppLayout'
import { ChatPage } from '@/pages/ChatPage'
import { PlaceholderPage } from '@/pages/PlaceholderPage'

function App() {
  return (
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

        <Route
          path="/security/dashboard"
          element={
            <PlaceholderPage
              title="Обзор безопасности"
              description="Мониторинг активности AI-приложений"
            />
          }
        />

        <Route
          path="/security/events"
          element={
            <PlaceholderPage
              title="События безопасности"
              description="Журнал проверок и обнаруженных угроз"
            />
          }
        />

        <Route
          path="/security/events/:eventId"
          element={
            <PlaceholderPage
              title="Детали события"
              description="Подробная информация о проверке безопасности"
            />
          }
        />

        <Route
          path="/policies"
          element={
            <PlaceholderPage
              title="Политики безопасности"
              description="Управление правилами защиты AI-приложений"
            />
          }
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
  )
}

export default App
