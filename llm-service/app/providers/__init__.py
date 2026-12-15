from app.config import Settings
from app.providers.base import LLMError, Provider
from app.providers.mock import MockProvider


def build_provider(settings: Settings) -> Provider:
    kind = settings.llm_service_provider.lower()
    if kind == "mock":
        return MockProvider()
    if kind in ("openai", "openai_compat"):
        from app.providers.openai_compat import OpenAICompatProvider

        return OpenAICompatProvider(settings)
    raise ValueError(f"unknown LLM_SERVICE_PROVIDER={settings.llm_service_provider!r}")


__all__ = ["LLMError", "Provider", "build_provider"]
