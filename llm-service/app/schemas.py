"""HTTP-контракт llm-service. Зеркалит Go-типы из backend/internal/llm/provider.go.

JSON — snake_case (по CONTRACT_FREEZE). Менять поля только вместе с Go-стороной.
"""

from typing import Any, Literal

from pydantic import BaseModel, Field

Role = Literal["system", "user", "assistant", "tool"]


class ToolCall(BaseModel):
    id: str
    name: str
    arguments: dict[str, Any] = Field(default_factory=dict)


class Message(BaseModel):
    role: Role
    content: str = ""
    # для role=assistant, если модель вызывала инструменты
    tool_calls: list[ToolCall] = Field(default_factory=list)
    # для role=tool: на какой вызов это ответ
    tool_call_id: str | None = None


class ToolSpec(BaseModel):
    """Описание инструмента, которое видит модель (не сам инструмент!)."""

    name: str
    description: str = ""
    parameters: dict[str, Any] = Field(
        default_factory=lambda: {"type": "object", "properties": {}}
    )


class GenerateRequest(BaseModel):
    messages: list[Message] = Field(min_length=1)
    tools: list[ToolSpec] = Field(default_factory=list)
    model: str | None = None
    temperature: float | None = Field(default=None, ge=0, le=2)
    max_tokens: int | None = Field(default=None, gt=0, le=32000)
    request_id: str | None = None


class Usage(BaseModel):
    prompt_tokens: int = 0
    completion_tokens: int = 0
    total_tokens: int = 0


class GenerateResponse(BaseModel):
    content: str = ""
    tool_calls: list[ToolCall] = Field(default_factory=list)
    finish_reason: str = "stop"
    model: str
    provider: str
    usage: Usage = Field(default_factory=Usage)
    latency_ms: int = 0


class ErrorBody(BaseModel):
    code: str
    message: str
    request_id: str | None = None
    details: dict[str, Any] = Field(default_factory=dict)


class ErrorResponse(BaseModel):
    error: ErrorBody
