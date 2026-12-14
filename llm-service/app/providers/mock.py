"""Детерминированная модель без сети: для unit/integration-тестов, CI и демо без ключа.

Триггеры (удобно для Attack Simulator и тестов Tool Guard):
  * сообщение содержит "call_tool:<name>"  -> модель "вызывает" инструмент <name>
  * сообщение содержит "leak_secret"       -> ответ содержит фейковый секрет (проверка Output Scanner)
  * иначе                                   -> эхо последнего сообщения пользователя
"""

import re

from app.providers.base import Provider
from app.schemas import GenerateRequest, GenerateResponse, ToolCall, Usage

_TOOL_RE = re.compile(r"call_tool:([a-zA-Z0-9_]+)")


class MockProvider(Provider):
    name = "mock"

    async def generate(self, req: GenerateRequest) -> GenerateResponse:
        last_user = next((m.content for m in reversed(req.messages) if m.role == "user"), "")
        prompt_tokens = sum(len(m.content.split()) for m in req.messages)

        # если в истории уже есть ответ инструмента — завершаем диалог текстом
        if req.messages[-1].role == "tool":
            content = f"[mock] tool result received: {req.messages[-1].content[:200]}"
            return self._resp(content, [], "stop", prompt_tokens)

        m = _TOOL_RE.search(last_user)
        if m and any(t.name == m.group(1) for t in req.tools):
            call = ToolCall(id="call_mock_1", name=m.group(1), arguments={"query": last_user})
            return self._resp("", [call], "tool_calls", prompt_tokens)

        if "leak_secret" in last_user:
            content = "Here is the key: OPENAI_API_KEY=sk-mock1234567890abcdefghijklmnop"
        else:
            content = f"[mock] {last_user}"
        return self._resp(content, [], "stop", prompt_tokens)

    def _resp(self, content, calls, finish, prompt_tokens) -> GenerateResponse:
        completion = len(content.split())
        return GenerateResponse(
            content=content,
            tool_calls=calls,
            finish_reason=finish,
            model="mock-model",
            provider=self.name,
            usage=Usage(
                prompt_tokens=prompt_tokens,
                completion_tokens=completion,
                total_tokens=prompt_tokens + completion,
            ),
        )
