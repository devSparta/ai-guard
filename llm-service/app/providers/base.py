from abc import ABC, abstractmethod

from app.schemas import GenerateRequest, GenerateResponse


class LLMError(Exception):
    """Ошибка провайдера, уже переведённая в коды из ERRORS_AND_EVENTS.md."""

    def __init__(self, code: str, message: str, http_status: int, retryable: bool = False):
        super().__init__(message)
        self.code = code
        self.message = message
        self.http_status = http_status
        self.retryable = retryable


class Provider(ABC):
    name: str

    @abstractmethod
    async def generate(self, req: GenerateRequest) -> GenerateResponse: ...

    async def aclose(self) -> None:  # pragma: no cover
        return None
