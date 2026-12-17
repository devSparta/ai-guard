# Контракт студента 1 — Backend

Студент 1 отвечает за интеграционный каркас проекта.

Backend гарантирует остальным стабильный `/api/v1`, единые domain types, Auth/RBAC, request/trace IDs, persistence, orchestration, Security Events и OpenAPI.

Backend ожидает от Security:

```go
type Detector interface {
    Name() string
    Analyze(ctx context.Context, input SecurityInput) (DetectionResult, error)
}
```

Backend ожидает от LLM:

```go
type LLMProvider interface {
    Name() string
    Generate(ctx context.Context, req GenerateRequest) (GenerateResponse, error)
}
```

Backend ожидает от Tool:

```go
type Tool interface {
    Definition() ToolDefinition
    Execute(ctx context.Context, input ToolInput) (ToolResult, error)
}
```

Backend не должен знать внутренний алгоритм detector, зависеть от конкретного LLM vendor или разрешать agent выполнять tools в обход Tool Guard.

## Запуск через Docker Compose

В корне проекта создайте .env из .env.example, если файла ещё нет. Сохраните действующие секреты и пароль существующей базы. Для первого запуска задайте разные случайные значения POSTGRES_PASSWORD, JWT_SECRET, BOOTSTRAP_PASSWORD и LLM_SERVICE_TOKEN. В Git Bash каждое значение можно получить командой `openssl rand -hex 32`. Файл .env исключён из Git.

```bash
docker compose config -q
docker compose up -d --build --wait
curl --retry 10 --retry-connrefused --retry-delay 1 -fsS http://127.0.0.1:19887/ready
```

В примере APP_PORT=19887 и POSTGRES_PORT=19885. Внутри сети Compose бэкенд слушает порт 8080, а PostgreSQL — 5432. Если поменяли внешний порт API, подставьте его в адрес проверки. Команда `docker compose down` останавливает сервисы, сохраняя том PostgreSQL.

При первом запуске BOOTSTRAP_ORG, BOOTSTRAP_EMAIL и BOOTSTRAP_PASSWORD создают организацию и администратора. Пароль существующего аккаунта при повторном запуске не меняется. При запуске Go без Compose передайте настройки через переменные процесса. Для отдельной базы можно задать DATABASE_URL. Go не загружает .env автоматически.

## Проверка интеграции

Compose соединяет Go с Python по внутреннему адресу `http://llm-service:8090`. В режиме SECURITY_MODE=fixture включите LLM_SERVICE_PROVIDER=mock. Команда `curl -fsS http://127.0.0.1:19887/ready` проверяет API и базу. Для проверки модели отправьте `Hello` через авторизованный чат. Ожидается ответ `[mock] Hello`.

Для проверки маскирования, согласования и блокировки предусмотрены `[demo:mask]`, `[demo:confirm]`, `[demo:review]` и `[demo:block]`. Режим ограничен синтетическими сообщениями. Для автономного запуска Go без Python задайте LLM_PROVIDER=mock.

В режиме fixture реальные детекторы и инструменты отключены. Для подключения защиты передайте в app.BuildWithPipeline фабрику domain.Pipeline. Она получает общие для процесса лимиты optimizer.Limits. Метод Bind оборачивает предоставленный командой Detector в ограничитель конкурентности. Индексы 0, 1, 2 соответствуют Prompt Injection, DLP, Secret. Значения по умолчанию WORKER_BUDGET=6 и DETECTOR_LOADS=100,240,80 взяты из учебного примера. Решатель можно запустить независимо от базы данных командой `go run ./cmd/optimize -w 6` из backend.
