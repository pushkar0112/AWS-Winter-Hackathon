"""Shared DynamoDB plumbing.

Repositories own every AWS call. Services never import boto3, which keeps the
business rules testable without AWS and makes the storage choice replaceable.
"""

from __future__ import annotations

import base64
import binascii
import json
from typing import Any, Mapping

import boto3
from botocore.exceptions import ClientError

from common.config import get_settings
from common.errors import NotFound, ValidationFailed

_CONDITIONAL_FAILURE = "ConditionalCheckFailedException"
_TRANSACTION_CANCELLED = "TransactionCanceledException"


def is_conditional_failure(error: ClientError) -> bool:
    return error.response.get("Error", {}).get("Code") == _CONDITIONAL_FAILURE


def is_transaction_cancelled(error: ClientError) -> bool:
    return error.response.get("Error", {}).get("Code") == _TRANSACTION_CANCELLED


def encode_cursor(last_key: Mapping[str, Any] | None) -> str | None:
    if not last_key:
        return None
    raw = json.dumps(last_key, separators=(",", ":"), default=str).encode("utf-8")
    return base64.urlsafe_b64encode(raw).decode("ascii")


def decode_cursor(token: str | None) -> dict[str, Any] | None:
    if not token:
        return None
    try:
        raw = base64.urlsafe_b64decode(token.encode("ascii")).decode("utf-8")
        key = json.loads(raw)
    except (ValueError, binascii.Error, UnicodeDecodeError) as exc:
        raise ValidationFailed("The pagination token is not valid.") from exc
    if not isinstance(key, dict):
        raise ValidationFailed("The pagination token is not valid.")
    return key


class BaseRepository:
    """Lazily resolves one DynamoDB table per cold start."""

    def __init__(self, table_name: str, table: Any | None = None) -> None:
        self.table_name = table_name
        self._table = table

    @property
    def table(self) -> Any:
        if self._table is None:
            settings = get_settings()
            resource = boto3.resource(
                "dynamodb",
                region_name=settings.region,
                endpoint_url=settings.dynamodb_endpoint_url,
            )
            self._table = resource.Table(self.table_name)
        return self._table

    def _get_or_raise(self, key: Mapping[str, Any], label: str) -> dict[str, Any]:
        response = self.table.get_item(Key=dict(key))
        item = response.get("Item")
        if not item:
            raise NotFound(f"{label} not found.")
        return item
