"""Small API Gateway proxy router.

One Lambda per resource keeps deployments and IAM small. Each handler module
declares its routes, and this router validates the envelope, enforces roles and
maps errors to JSON responses.
"""

from __future__ import annotations

import base64
import json
import re
import time
from dataclasses import dataclass, field
from typing import Any, Callable, Iterable, Mapping

from pydantic import BaseModel, ValidationError

from common.auth import Identity, get_identity
from common.errors import AppError, Forbidden, MethodNotAllowed, NotFound, ValidationFailed
from common.logging import get_logger
from common.responses import HandlerResult, failure, success
from models.enums import Role

logger = get_logger("blanketrun.router")

HandlerFn = Callable[["ApiRequest"], Any]


@dataclass(frozen=True)
class ApiRequest:
    method: str
    path: str
    path_params: dict[str, str]
    query: dict[str, str]
    body: dict[str, Any]
    identity: Identity
    request_id: str
    raw_event: Mapping[str, Any] = field(default_factory=dict)

    def require_body(self, model: type[BaseModel]) -> Any:
        """Validate the JSON body with a Pydantic model."""

        return model.model_validate(self.body)

    def query_int(self, name: str, default: int, *, minimum: int = 1, maximum: int = 100) -> int:
        raw = self.query.get(name)
        if raw is None or raw == "":
            return default
        try:
            value = int(raw)
        except ValueError as exc:
            raise ValidationFailed(f"Query parameter '{name}' must be a number.") from exc
        if value < minimum or value > maximum:
            raise ValidationFailed(
                f"Query parameter '{name}' must be between {minimum} and {maximum}."
            )
        return value


@dataclass(frozen=True)
class Route:
    method: str
    pattern: str
    roles: frozenset[Role]
    handler: HandlerFn
    regex: re.Pattern[str]

    def match(self, method: str, path: str) -> dict[str, str] | None:
        if method != self.method:
            return None
        matched = self.regex.fullmatch(path)
        if not matched:
            return None
        return matched.groupdict()


class Router:
    def __init__(self, name: str) -> None:
        self.name = name
        self._routes: list[Route] = []

    def route(
        self,
        method: str,
        pattern: str,
        *,
        roles: Iterable[Role],
    ) -> Callable[[HandlerFn], HandlerFn]:
        verb = method.upper()
        compiled = re.compile(
            "^" + re.sub(r"\{([a-zA-Z_][a-zA-Z0-9_]*)\}", r"(?P<\1>[^/]+)", pattern) + "$"
        )

        def decorator(handler: HandlerFn) -> HandlerFn:
            self._routes.append(
                Route(
                    method=verb,
                    pattern=pattern,
                    roles=frozenset(roles),
                    handler=handler,
                    regex=compiled,
                )
            )
            return handler

        return decorator

    def resolve(self, method: str, path: str) -> tuple[Route, dict[str, str]]:
        path_matched = False
        for route in self._routes:
            params = route.match(method, path)
            if params is not None:
                return route, params
            if route.regex.fullmatch(path):
                path_matched = True

        if path_matched:
            raise MethodNotAllowed()
        raise NotFound("No API route matches this path.")

    def allow_methods(self, path: str) -> list[str]:
        return [route.method for route in self._routes if route.regex.fullmatch(path)]


def _request_id(event: Mapping[str, Any], context: Any) -> str:
    request_context = event.get("requestContext") or {}
    return str(
        request_context.get("requestId")
        or getattr(context, "aws_request_id", None)
        or "local-request"
    )


def _method_and_path(event: Mapping[str, Any]) -> tuple[str, str]:
    request_context = event.get("requestContext") or {}
    method = str(
        event.get("httpMethod")
        or request_context.get("http", {}).get("method")
        or "GET"
    ).upper()

    path = str(event.get("rawPath") or event.get("path") or "/")
    stage = request_context.get("stage")
    if stage and path.startswith(f"/{stage}/"):
        path = path[len(stage) + 1 :]
    if len(path) > 1 and path.endswith("/"):
        path = path.rstrip("/")
    return method, path


def _query_params(event: Mapping[str, Any]) -> dict[str, str]:
    params = event.get("queryStringParameters") or {}
    result: dict[str, str] = {}
    if isinstance(params, Mapping):
        for key, value in params.items():
            if value is not None:
                result[str(key)] = str(value)
    return result


def _parse_body(event: Mapping[str, Any]) -> dict[str, Any]:
    raw = event.get("body")
    if raw in (None, ""):
        return {}

    if event.get("isBase64Encoded"):
        try:
            raw = base64.b64decode(str(raw)).decode("utf-8")
        except (ValueError, UnicodeDecodeError) as exc:
            raise ValidationFailed("Request body is not valid UTF-8.") from exc

    try:
        parsed = json.loads(str(raw))
    except json.JSONDecodeError as exc:
        raise ValidationFailed("Request body must be valid JSON.") from exc

    if not isinstance(parsed, dict):
        raise ValidationFailed("Request body must be a JSON object.")
    return parsed


def _validation_details(exc: ValidationError) -> list[dict[str, Any]]:
    details: list[dict[str, Any]] = []
    for error in exc.errors():
        location = ".".join(str(part) for part in error.get("loc", ()))
        details.append(
            {
                "field": location or "body",
                "message": error.get("msg", "Invalid value."),
                "type": error.get("type", "value_error"),
            }
        )
    return details


def handle(router: Router, event: Mapping[str, Any], context: Any = None) -> dict[str, Any]:
    started = time.perf_counter()
    request_id = _request_id(event, context)
    method, path = _method_and_path(event)
    identity: Identity | None = None
    status_code = 500

    try:
        identity = get_identity(event)
        route, params = router.resolve(method, path)

        if identity.role not in route.roles:
            raise Forbidden()

        request = ApiRequest(
            method=method,
            path=path,
            path_params=params,
            query=_query_params(event),
            body=_parse_body(event),
            identity=identity,
            request_id=request_id,
            raw_event=event,
        )

        result = route.handler(request)

        if isinstance(result, HandlerResult):
            response = success(
                result.data,
                status_code=result.status_code,
                meta=result.meta,
                request_id=request_id,
            )
        else:
            response = success(result, request_id=request_id)

        status_code = int(response["statusCode"])
        return response

    except AppError as exc:
        status_code = exc.status_code
        return failure(
            status_code=exc.status_code,
            code=exc.code,
            message=exc.message,
            details=exc.details,
            request_id=request_id,
        )
    except ValidationError as exc:
        status_code = 400
        return failure(
            status_code=400,
            code="VALIDATION_ERROR",
            message="The request is not valid.",
            details=_validation_details(exc),
            request_id=request_id,
        )
    except Exception:  # noqa: BLE001 - last line of defence for the Lambda
        logger.exception(
            "unhandled_error",
            extra={"request_id": request_id, "route": path, "method": method},
        )
        return failure(
            status_code=500,
            code="INTERNAL_ERROR",
            message="Something went wrong. Try again later.",
            request_id=request_id,
        )
    finally:
        duration_ms = round((time.perf_counter() - started) * 1000, 2)
        logger.info(
            "request_completed",
            extra={
                "request_id": request_id,
                "method": method,
                "route": path,
                "status": status_code,
                "duration_ms": duration_ms,
                "role": identity.role.value if identity else None,
            },
        )
