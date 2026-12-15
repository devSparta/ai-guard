"""Настройки llm-service. Всё читается из переменных окружения (.env)."""

from functools import lru_cache

from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=".env", extra="ignore")

    # mock — без сети, для тестов и CI; openai — любой OpenAI-совместимый API
    llm_provider: str = "mock"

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
