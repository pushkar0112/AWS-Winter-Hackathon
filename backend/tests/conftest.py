"""Shared test fixtures.

No AWS call is made. Repositories are replaced with in-memory fakes, and the
few repository tests use a mocked boto3 table.
"""

from __future__ import annotations

import json
import os
from typing import Any

import pytest

os.environ.setdefault("ENVIRONMENT", "local")
os.environ.setdefault("ALLOW_DEV_AUTH", "true")
os.environ.setdefault("AWS_REGION", "us-east-1")

from common.config import reset_settings_cache  # noqa: E402


@pytest.fixture(autouse=True)
def local_settings(monkeypatch: pytest.MonkeyPatch):
    monkeypatch.setenv("ENVIRONMENT", "local")
    monkeypatch.setenv("ALLOW_DEV_AUTH", "true")
    reset_settings_cache()
    yield
    reset_settings_cache()


def api_event(
    method: str,
    path: str,
    *,
    role: str | None = None,
    user_id: str | None = None,
    name: str | None = None,
    shelter_id: str | None = None,
    body: Any = None,
    query: dict[str, str] | None = None,
) -> dict[str, Any]:
    """Build a REST API Gateway proxy event with Cognito JWT claims."""

    claims: dict[str, Any] = {}
    if role:
        claims = {
            "sub": user_id or f"{role}-1",
            "cognito:groups": [role],
            "custom:role": role,
            "name": name or f"{role.title()} User",
            "email": f"{role}@example.test",
        }
        if shelter_id:
            claims["custom:shelterId"] = shelter_id

    return {
        "httpMethod": method.upper(),
        "path": path,
        "resource": path,
        "headers": {"Content-Type": "application/json"},
        "queryStringParameters": query,
        "body": json.dumps(body) if body is not None else None,
        "isBase64Encoded": False,
        "requestContext": {
            "requestId": "test-request-id",
            "stage": "v1",
            "authorizer": {"jwt": {"claims": claims}},
        },
    }


def parse(response: dict[str, Any]) -> dict[str, Any]:
    return json.loads(response["body"])


@pytest.fixture
def event():
    return api_event
