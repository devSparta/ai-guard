# AI Guard

**AI Guard** — учебный программный продукт для защиты корпоративных LLM-приложений и AI-агентов.

Система находится между пользователем, языковой моделью и инструментами агента. Её задача — проверять входные данные, внешние документы, вызовы инструментов и ответы модели, чтобы снизить риск prompt injection, утечек конфиденциальных данных и выполнения опасных действий.

Проект разрабатывается командой из четырёх студентов направления **«Программная инженерия»**.

## Запуск через Docker Compose

При первом запуске скопируйте `.env.example` в `.env` и задайте свои пароли и ключи.
Из корня проекта выполните `docker compose up -d --build`.
Откройте [страницу входа](http://127.0.0.1:5173/login) и войдите с учётной записью своей организации.
Демо-режим на странице входа работает локально и не обращается к API.

Если порт занят, измените `FRONTEND_PORT` в `.env` и повторите запуск.
Nginx раздаёт сборку React и передаёт запросы `/api/v1/` на `backend:8080` в сети Compose.
Для этого режима можно оставить `CORS_ORIGIN` пустым.
После изменения клиентского кода выполните `docker compose up -d --build frontend`.

## Основной стек

| Область | Технология |
|---|---|
| Backend | Go |
| HTTP API | `net/http` на старте, при необходимости Gin |
| База данных | PostgreSQL |
| Frontend | React + TypeScript |
| API-контракт | OpenAPI 3.0 |
| Контейнеризация | Docker / Docker Compose |
| CI | GitHub Actions |
| Опциональный ML | отдельный Python-сервис |

## Кто за что отвечает

| Участник | Основная зона |
|---|---|
| **Студент 1** | Go backend, архитектура, БД, API, Auth/RBAC, orchestration |
| **Студент 2** | Security Engine: Prompt Injection, DLP, Secret Detector, Risk Engine |
| **Студент 3** | React frontend, Dashboard, Chat, Security Events |
| **Студент 4** | LLM Provider, AI Agent, Tools, Tool Guard integration, Docker, CI |

Подробное распределение: [`docs/TEAM_AND_OWNERSHIP.md`](docs/TEAM_AND_OWNERSHIP.md).

## Документация

- [`docs/PROJECT_OVERVIEW.md`](docs/PROJECT_OVERVIEW.md) — что строим и где границы продукта;
- [`docs/SECURITY_DESIGN.md`](docs/SECURITY_DESIGN.md) — защитный конвейер;
- [`docs/DECOMPOSITION.md`](docs/DECOMPOSITION.md) — декомпозиция;
- [`docs/TEAM_AND_OWNERSHIP.md`](docs/TEAM_AND_OWNERSHIP.md) — зоны ответственности;
- [`docs/contracts/`](docs/contracts/) — зафиксированные контракты;
- [`docs/spec/openapi.yaml`](docs/spec/openapi.yaml) — HTTP API;
