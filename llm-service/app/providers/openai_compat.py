"""Провайдер для любого OpenAI-совместимого API (OpenAI, DeepSeek, Qwen/DashScope,
OpenRouter, YandexGPT через OpenAI-совместимый endpoint, vLLM/Ollama и т.д.).

Переключение между ними — только переменными LLM_BASE_URL / LLM_MODEL / LLM_API_KEY.
"""

import json
import logging

import openai
from openai import AsyncOpenAI

from app.config import Settings
from app.providers.base import LLMError, Provider
from app.schemas import GenerateRequest, GenerateResponse, Message, ToolCall, Usage

log = logging.getLogger("llm-service.openai")


class OpenAICompatProvider(Provider):
    name = "openai"

    def __init__(self, settings: Settings):
        if not settings.llm_api_key:
            raise RuntimeError("LLM_API_KEY is empty: set it or use LLM_SERVICE_PROVIDER=mock")
        self._s = settings
        self._client = AsyncOpenAI(
            api_key=settings.llm_api_key,
            base_url=settings.llm_base_url or None,
            timeout=settings.llm_timeout_seconds,
            max_retries=settings.llm_max_retries,  # SDK сам ретраит 429/5xx с backoff
        )

    async def aclose(self) -> None:
        await self._client.close()

    async def generate(self, req: GenerateRequest) -> GenerateResponse:
        kwargs = {
            "model": req.model or self._s.llm_model,
            "messages": [_to_openai_message(m) for m in req.messages],
            "temperature": req.temperature
            if req.temperature is not None
            else self._s.llm_default_temperature,
            "max_tokens": req.max_tokens or self._s.llm_default_max_tokens,
        }
        if req.tools:
            kwargs["tools"] = [
                {
                    "type": "function",
                    "function": {
                        "name": t.name,
                        "description": t.description,
                        "parameters": t.parameters,
                    },
                }
                for t in req.tools
            ]

        try:
            completion = await self._client.chat.completions.create(**kwargs)
        except openai.APITimeoutError as e:
            raise LLMError("LLM_UNAVAILABLE","LLM request timed out", 504, retryable=True) from e
        except openai.RateLimitError as e:
            raise LLMError("RATE_LIMITED", "LLM rate limit exceeded", 429, retryable=True) from e
        except (openai.AuthenticationError, openai.PermissionDeniedError) as e:
            # не раскрываем детали ключа наружу
            log.error("LLM auth error: %s", type(e).__name__)
            raise LLMError("LLM_UNAVAILABLE", "LLM authentication failed", 502) from e
        except openai.BadRequestError as e:
            raise LLMError("VALIDATION_ERROR", f"LLM rejected request: {e.message}", 400) from e
        except openai.APIConnectionError as e:
            raise LLMError("LLM_UNAVAILABLE", "cannot reach LLM provider", 502, retryable=True) from e
        except openai.APIStatusError as e:
            raise LLMError(
                "LLM_UNAVAILABLE", f"LLM provider error {e.status_code}", 502, retryable=True
            ) from e

        if not completion.choices:
            raise LLMError("LLM_UNAVAILABLE", "LLM returned no choices", 502, retryable=True)

        choice = completion.choices[0]
        msg = choice.message
        calls = [
            ToolCall(id=tc.id, name=tc.function.name, arguments=_parse_args(tc.function.arguments))
            for tc in (msg.tool_calls or [])
            if getattr(tc, "function", None) is not None
        ]
        u = completion.usage
        return GenerateResponse(
            content=msg.content or "",
            tool_calls=calls,
            finish_reason=_finish_reason(choice.finish_reason, bool(calls)),
            model=completion.model or kwargs["model"],
            provider=self.name,
            usage=Usage(
                prompt_tokens=getattr(u, "prompt_tokens", 0) or 0,
                completion_tokens=getattr(u, "completion_tokens", 0) or 0,
                total_tokens=getattr(u, "total_tokens", 0) or 0,
            ),
        )


def _to_openai_message(m: Message) -> dict:
    out: dict = {"role": m.role, "content": m.content}
    if m.role == "assistant" and m.tool_calls:
        out["tool_calls"] = [
            {
                "id": tc.id,
                "type": "function",
                "function": {"name": tc.name, "arguments": json.dumps(tc.arguments, ensure_ascii=False)},
            }
            for tc in m.tool_calls
        ]
    if m.role == "tool":
        out["tool_call_id"] = m.tool_call_id or ""
    return out


def _finish_reason(raw: str | None, has_calls: bool) -> str:
    """Backend принимает вызовы инструментов только с причиной tool_calls, а часть совместимых
    API присылает вместе с ними stop. Обрезанный ответ (length) остаётся обрезанным."""
    if has_calls and raw in (None, "stop", "function_call"):
        return "tool_calls"
    return raw or "stop"


def _parse_args(raw: str | None) -> dict:
    """Модель может вернуть битый JSON — не падаем, а отдаём как есть для Tool Guard."""
    if not raw:
        return {}
    try:
        val = json.loads(raw)
        return val if isinstance(val, dict) else {"_value": val}
    except json.JSONDecodeError:
        return {"_raw": raw}
