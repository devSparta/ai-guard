import json

import httpx
import pytest
from fastapi.testclient import TestClient

from app.config import Settings, get_settings
from app.main import app
from app.providers.openai_compat import OpenAICompatProvider


@pytest.fixture
def client(monkeypatch):
    monkeypatch.setenv("LLM_SERVICE_PROVIDER", "mock")
    monkeypatch.setenv("LLM_SERVICE_TOKEN", "test-token")
    get_settings.cache_clear()
    with TestClient(app) as c:
        yield c
    get_settings.cache_clear()


H = {"X-Service-Token": "test-token", "X-Request-ID": "req-1"}


def test_health(client):
    r = client.get("/health")
    assert r.status_code == 200
    assert r.json() == {"status": "ok", "provider": "mock"}


def test_generate_text(client):
    r = client.post("/v1/generate", headers=H, json={"messages": [{"role": "user", "content": "hello"}]})
    assert r.status_code == 200
    body = r.json()
    assert body["content"] == "[mock] hello"
    assert body["provider"] == "mock"
    assert body["usage"]["total_tokens"] > 0
    assert body["tool_calls"] == []


def test_generate_tool_call(client):
    r = client.post(
        "/v1/generate",
        headers=H,
        json={
            "messages": [{"role": "user", "content": "please call_tool:search_documents"}],
            "tools": [{"name": "search_documents", "description": "search"}],
        },
    )
    body = r.json()
    assert body["finish_reason"] == "tool_calls"
    assert body["tool_calls"][0]["name"] == "search_documents"


def test_wrong_token_rejected(client):
    r = client.post("/v1/generate", headers={"X-Service-Token": "bad"},
                    json={"messages": [{"role": "user", "content": "x"}]})
    assert r.status_code == 401
    assert r.json()["error"]["code"] == "UNAUTHORIZED"


def test_validation_error_format(client):
    r = client.post("/v1/generate", headers=H, json={"messages": []})
    assert r.status_code == 422
    assert r.json()["error"]["code"] == "VALIDATION_ERROR"
    assert r.json()["error"]["request_id"] == "req-1"


# ---- OpenAI-совместимый провайдер на фейковом HTTP-сервере (без реального ключа) ----

def _provider_with_transport(handler) -> OpenAICompatProvider:
    s = Settings(_env_file=None, llm_service_provider="openai", llm_api_key="sk-test", llm_base_url="http://fake/v1",
                 llm_model="test-model", llm_max_retries=0)
    p = OpenAICompatProvider(s)
    p._client = p._client.with_options(http_client=httpx.AsyncClient(transport=httpx.MockTransport(handler)))
    return p


@pytest.mark.anyio
async def test_openai_provider_parses_tool_calls():
    def handler(request: httpx.Request):
        sent = json.loads(request.content)
        assert sent["model"] == "test-model"
        assert sent["tools"][0]["function"]["name"] == "read_document"
        return httpx.Response(200, json={
            "id": "x", "object": "chat.completion", "created": 0, "model": "test-model",
            "choices": [{"index": 0, "finish_reason": "tool_calls", "message": {
                "role": "assistant", "content": None,
                "tool_calls": [{"id": "c1", "type": "function",
                                "function": {"name": "read_document", "arguments": "{\"id\": \"42\"}"}}]}}],
            "usage": {"prompt_tokens": 10, "completion_tokens": 5, "total_tokens": 15},
        })

    from app.schemas import GenerateRequest
    p = _provider_with_transport(handler)
    resp = await p.generate(GenerateRequest(
        messages=[{"role": "user", "content": "read doc 42"}],
        tools=[{"name": "read_document"}],
    ))
    assert resp.tool_calls[0].arguments == {"id": "42"}
    assert resp.usage.total_tokens == 15


@pytest.mark.anyio
@pytest.mark.parametrize("raw, has_calls, expected", [
    ("tool_calls", True, "tool_calls"),
    ("stop", True, "tool_calls"),  # так отвечают некоторые совместимые API
    ("length", True, "length"),  # обрезанный вызов нельзя выдавать за целый
    ("stop", False, "stop"),
])
async def test_openai_provider_normalizes_finish_reason(raw, has_calls, expected):
    from app.schemas import GenerateRequest

    message = {"role": "assistant", "content": "ok"}
    if has_calls:
        message["tool_calls"] = [{"id": "c1", "type": "function", "function": {"name": "f", "arguments": "{}"}}]
    p = _provider_with_transport(lambda r: httpx.Response(200, json={
        "id": "x", "object": "chat.completion", "created": 0, "model": "test-model",
        "choices": [{"index": 0, "finish_reason": raw, "message": message}],
    }))
    resp = await p.generate(GenerateRequest(messages=[{"role": "user", "content": "x"}]))
    assert resp.finish_reason == expected


@pytest.mark.anyio
async def test_openai_provider_maps_rate_limit():
    from app.providers.base import LLMError
    from app.schemas import GenerateRequest

    p = _provider_with_transport(lambda r: httpx.Response(429, json={"error": {"message": "slow down"}}))
    with pytest.raises(LLMError) as ei:
        await p.generate(GenerateRequest(messages=[{"role": "user", "content": "x"}]))
    assert ei.value.code == "RATE_LIMITED" and ei.value.http_status == 429


@pytest.fixture
def anyio_backend():
    return "asyncio"
