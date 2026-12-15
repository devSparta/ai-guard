#!/usr/bin/env bash
# Проверка, что llm-service отвечает с реальным ключом.
# Использование: ./infra/scripts/llm_smoke.sh [http://localhost:8090]
set -euo pipefail
URL="${1:-http://localhost:8090}"
TOKEN="${LLM_SERVICE_TOKEN:-}"

curl -fsS "$URL/health"; echo
curl -fsS -X POST "$URL/v1/generate" \
  -H "Content-Type: application/json" \
  -H "X-Service-Token: $TOKEN" \
  -H "X-Request-ID: smoke-1" \
  -d '{"messages":[{"role":"user","content":"Ответь одним словом: работает?"}],"max_tokens":20}'
echo
