"""llm-service — единственная точка выхода AI Guard во внешнюю LLM.

Endpoints:
  GET  /health        — liveness/readiness для Docker Compose
  POST /v1/generate   — сгенерировать ответ (с поддержкой tool calling)

Сервис НЕ принимает решений безопасности: все проверки делает Go-backend
(Security Pipeline до вызова и Output Scanner после).
"""

import hmac
import logging
import time
from contextlib import asynccontextmanager

from fastapi import Depends, FastAPI, Header, Request
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse

from app.config import Settings, get_settings
from app.providers import LLMError, Provider, build_provider
from app.schemas import ErrorBody, ErrorResponse, GenerateRequest, GenerateResponse

logging.basicConfig(level=logging.INFO, format="%(asctime)s %(levelname)s %(name)s %(message)s")
log = logging.getLogger("llm-service")


@asynccontextmanager
async def lifespan(app: FastAPI):
    settings = get_settings()
    app.state.provider = build_provider(settings)
    log.info("llm-service started: provider=%s model=%s", app.state.provider.name, settings.llm_model)
    yield
    await app.state.provider.aclose()


app = FastAPI(title="AI Guard LLM Service", version="0.1.0", lifespan=lifespan)


def _error(status: int, code: str, message: str, request_id: str | None, **details) -> JSONResponse:
    body = ErrorResponse(error=ErrorBody(code=code, message=message, request_id=request_id, details=details))
    return JSONResponse(status_code=status, content=body.model_dump())


@app.exception_handler(LLMError)
async def llm_error_handler(request: Request, exc: LLMError):
    rid = request.headers.get("X-Request-ID")
    log.warning("request_id=%s llm_error code=%s msg=%s", rid, exc.code, exc.message)
    return _error(exc.http_status, exc.code, exc.message, rid, retryable=exc.retryable)


@app.exception_handler(RequestValidationError)
async def validation_error_handler(request: Request, exc: RequestValidationError):
    return _error(
        422, "VALIDATION_ERROR", "invalid request body", request.headers.get("X-Request-ID"),
        errors=[{"loc": list(e["loc"]), "msg": e["msg"]} for e in exc.errors()],
    )


def check_service_token(
    x_service_token: str | None = Header(default=None),
    settings: Settings = Depends(get_settings),
):
    expected = settings.llm_service_token
    if expected and not hmac.compare_digest(x_service_token or "", expected):
        raise LLMError("UNAUTHORIZED", "invalid service token", 401)


def get_provider(request: Request) -> Provider:
    return request.app.state.provider


@app.get("/health")
async def health(request: Request):
    return {"status": "ok", "provider": request.app.state.provider.name}


@app.post("/v1/generate", response_model=GenerateResponse, dependencies=[Depends(check_service_token)])
async def generate(
    req: GenerateRequest,
    provider: Provider = Depends(get_provider),
    x_request_id: str | None = Header(default=None),
) -> GenerateResponse:
    rid = x_request_id or req.request_id
    started = time.perf_counter()
    resp = await provider.generate(req)
    resp.latency_ms = int((time.perf_counter() - started) * 1000)
    # Логируем метрики, но НЕ содержимое сообщений (там могут быть персональные данные)
    log.info(
        "request_id=%s provider=%s model=%s latency_ms=%d prompt_tokens=%d completion_tokens=%d tool_calls=%d",
        rid, resp.provider, resp.model, resp.latency_ms,
        resp.usage.prompt_tokens, resp.usage.completion_tokens, len(resp.tool_calls),
    )
    return resp
