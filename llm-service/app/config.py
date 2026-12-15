"""Настройки llm-service.

Источники (по убыванию приоритета):
  1. переменные окружения (в Docker их передаёт docker-compose);
  2. общий .env в КОРНЕ репозитория (локальный запуск без Docker).
"""

from functools import lru_cache
from pathlib import Path

from pydantic_settings import BaseSettings, SettingsConfigDict

# llm-service/app/config.py -> parents[2] = корень репозитория.
# В Docker-образе этого файла нет — тогда настройки берутся только из окружения.
ROOT_ENV_FILE = Path(__file__).resolve().parents[2] / ".env"


class Settings(BaseSettings):
    # extra="ignore": в общем .env есть переменные Go-backend и PostgreSQL — их пропускаем
    model_config = SettingsConfigDict(env_file=ROOT_ENV_FILE, extra="ignore")

    # LLM_SERVICE_PROVIDER: mock — без сети (тесты, CI); openai — любой OpenAI-совместимый API.
    # Имя отличается от LLM_PROVIDER, потому что LLM_PROVIDER в общем .env принадлежит Go-backend.
    llm_service_provider: str = "mock"

    # Ключ и адрес внешней LLM. Ключ живёт ТОЛЬКО в этом сервисе.
    llm_api_key: str = ""
    llm_base_url: str | None = None  # None = api.openai.com
    llm_model: str = "gpt-4o-mini"

    llm_timeout_seconds: float = 30.0
    llm_max_retries: int = 2
    llm_default_max_tokens: int = 1024
    llm_default_temperature: float = 0.2

    # Общий секрет между Go-backend и llm-service (заголовок X-Service-Token).
    # Пусто = проверка выключена (только для локальной разработки).
    llm_service_token: str = ""


@lru_cache
def get_settings() -> Settings:
    return Settings()
