
# AI Guard — Frontend

Пользовательский интерфейс платформы защиты корпоративных
AI-приложений и AI-агентов.

## Технологический стек

- React
- TypeScript
- Vite
- ESLint

## Требования

- Node.js 22.20.0 (проверенная версия)
- npm

## Установка и запуск

Выполнять команды из директории `frontend`.

```bash
npm ci
npm run dev
```

Приложение доступно по адресу http://localhost:5173.

## Проверка и сборка

```bash
npm run lint
npm run build
```

Результат production-сборки находится в директории `dist`.

## Структура проекта

- `src/api` — взаимодействие с Backend API.
- `src/components` — переиспользуемые компоненты.
- `src/features` — функциональные модули приложения.
- `src/hooks` — пользовательские React-хуки.
- `src/pages` — страницы приложения.
- `src/types` — типы TypeScript.
- `tests` — тесты frontend.

## API

Источник истины для API-контрактов:
[OpenAPI specification](../docs/spec/openapi.yaml).

Базовый путь API: `/api/v1`.

Frontend не вычисляет risk score и не принимает
решения безопасности самостоятельно.

## Текущий статус

- Инициализировано React-приложение.
- Настроены TypeScript, Vite и ESLint.
- Создана стартовая страница AI Guard.
- Интеграция с Backend API ещё не выполнена.
