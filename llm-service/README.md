# llm-service — подсистема «LLM API»

Python-сервис (FastAPI), через который AI Guard обращается к внешней LLM.
Владелец: студент 4. Решение описано в `docs/adr/ADR-002-python-llm-service.md`.

```text
React ─► Go backend ─► Security Pipeline ─► llm.HTTPProvider ──HTTP──► llm-service ─► внешняя LLM
                         ▲                        (Go)                   (Python, ключ здесь)
                         └──── Output Scanner ◄── ответ / tool_calls ◄──┘
```

## Структура

| Путь | Что внутри |
|---|---|
| `llm-service/app/main.py` | `GET /health`, `POST /v1/generate`, формат ошибок, сервисный токен |
| `llm-service/app/schemas.py` | HTTP-контракт (зеркало Go-типов) |
| `llm-service/app/providers/openai_compat.py` | любой OpenAI-совместимый API + tool calling + маппинг ошибок |
| `llm-service/app/providers/mock.py` | модель без сети (CI, демо, Attack Simulator) |
| `backend/internal/llm/` | Go: `LLMProvider`, `HTTPProvider`, `MockProvider`, `NewFromEnv()` |
| `backend/tests/integration/llm_service_test.go` | сквозной тест Go → Python |

## Контракт `POST /v1/generate`

Заголовки: `X-Service-Token` (если задан `LLM_SERVICE_TOKEN`), `X-Request-ID`.

```json
{
  "messages": [
    {"role": "system", "content": "Ты корпоративный ассистент."},
    {"role": "user", "content": "Найди договор №125"}
  ],
  "tools": [{"name": "search_documents", "description": "Поиск документов",
             "parameters": {"type": "object", "properties": {"query": {"type": "string"}}}}],
  "max_tokens": 512
}
```

Ответ:

```json
{
  "content": "",
  "tool_calls": [{"id": "call_1", "name": "search_documents", "arguments": {"query": "договор 125"}}],
  "finish_reason": "tool_calls",
  "model": "gpt-4o-mini", "provider": "openai",
  "usage": {"prompt_tokens": 61, "completion_tokens": 18, "total_tokens": 79},
  "latency_ms": 840
}
```

Ошибка — в общем формате API: `{"error": {"code": "LLM_UNAVAILABLE" | "RATE_LIMITED" | "VALIDATION_ERROR" | "UNAUTHORIZED", ...}}`.

## Локальный запуск

В проекте **один** файл настроек — `.env` в корне репозитория (в `.gitignore`).
Его читают и llm-service при локальном запуске, и Docker Compose.

```bash
cp .env.example .env    # в корне; заполнить LLM_SERVICE_PROVIDER, LLM_API_KEY, LLM_BASE_URL, LLM_MODEL
# токен: python -c "import secrets; print(secrets.token_hex(32))"

cd llm-service
python -m venv .venv && source .venv/bin/activate   # Windows: .venv\Scripts\activate
pip install -r requirements-dev.txt
pytest -q                                    # 7 тестов, без сети (всегда в mock-режиме)

uvicorn app.main:app --port 8090             # настройки из корневого .env
../infra/scripts/llm_smoke.sh
```

Переменная окружения важнее значения из `.env`, поэтому разово можно переопределить:
`LLM_SERVICE_PROVIDER=mock uvicorn app.main:app --port 8090`.

## Через Docker Compose

```bash
docker compose up --build    # тот же корневой .env
```

## Как Agent использует провайдер (Go)

```go
provider, err := llm.NewFromEnv() // в app/main при сборке зависимостей

resp, err := provider.Generate(ctx, llm.GenerateRequest{
    RequestID: requestID,
    Messages:  history,          // уже прошли Input Scanner
    Tools:     registry.Specs(), // описания инструментов, не сами инструменты
})
switch {
case errors.Is(err, llm.ErrRateLimited): // -> API error RATE_LIMITED, 429
case errors.Is(err, llm.ErrUnavailable): // -> API error LLM_UNAVAILABLE, 502
}
if resp.HasToolCalls() {
    for _, call := range resp.ToolCalls {
        decision := toolGuard.Check(ctx, call) // НИКОГДА не выполнять tool напрямую
        // ALLOW -> Execute -> результат через Security Pipeline (SourceToolResult)
        //          -> добавить Message{Role: llm.RoleTool, ToolCallID: call.ID, Content: ...}
        //          -> снова provider.Generate(...)
    }
}
// resp.Content -> Output Scanner -> пользователю
```

Ограничьте цикл агента (например, 5 итераций), чтобы модель не зациклилась на вызовах инструментов.
