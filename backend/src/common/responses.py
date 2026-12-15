"""HTTP response helpers shared by every handler."""

from __future__ import annotations

import json
from dataclasses import dataclass
from datetime import date, datetime
from decimal import Decimal
from enum import Enum
from typing import Any

from pydantic import BaseModel

from common.config import get_settings


@dataclass
class HandlerResult:
    """Return type for handlers that need a non-default status or metadata."""

    data: Any
    status_code: int = 200
    meta: dict[str, Any] | None = None


def to_jsonable(value: Any) -> Any:
    if isinstance(value, BaseModel):
        return value.model_dump(by_alias=True, mode="json")
    if isinstance(value, Decimal):
        number = float(value)
        return int(number) if number.is_integer() else number
    if isinstance(value, (datetime, date)):
        return value.isoformat()
    if isinstance(value, Enum):
        return value.value
    if isinstance(value, dict):
        return {key: to_jsonable(item) for key, item in value.items()}
    if isinstance(value, (list, tuple, set)):
        return [to_jsonable(item) for item in value]
    return value


def cors_headers() -> dict[str, str]:
    return {
        "Content-Type": "application/json",
        "Access-Control-Allow-Origin": get_settings().cors_origin,
        "Access-Control-Allow-Headers": "Authorization,Content-Type,x-dev-user-role,x-dev-user-id,x-dev-user-name,x-dev-user-shelter-id",
        "Access-Control-Allow-Methods": "GET,POST,PATCH,OPTIONS",
        "Cache-Control": "no-store",
    }


def json_response(status_code: int, payload: dict[str, Any]) -> dict[str, Any]:
    return {
        "statusCode": status_code,
        "headers": cors_headers(),
        "body": json.dumps(to_jsonable(payload), separators=(",", ":")),
    }


def success(
    data: Any,
    *,
    status_code: int = 200,
    meta: dict[str, Any] | None = None,
    request_id: str | None = None,
) -> dict[str, Any]:
    body: dict[str, Any] = {"data": to_jsonable(data)}
    if meta:
        body["meta"] = to_jsonable(meta)
    if request_id:
        body["requestId"] = request_id
    return json_response(status_code, body)


def failure(
    *,
    status_code: int,
    code: str,
    message: str,
    details: list[dict[str, Any]] | None = None,
    request_id: str | None = None,
) -> dict[str, Any]:
    body: dict[str, Any] = {
        "error": {
            "code": code,
            "message": message,
            "details": to_jsonable(details or []),
        }
    }
    if request_id:
        body["requestId"] = request_id
    return json_response(status_code, body)
