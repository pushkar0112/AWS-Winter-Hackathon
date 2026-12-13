"""Router behaviour: auth, roles, validation and error envelopes."""

from __future__ import annotations

from handlers import dashboard, donations
from tests.conftest import api_event, parse


def test_missing_identity_returns_401():
    response = donations.lambda_handler(api_event("GET", "/donations"), None)

    assert response["statusCode"] == 401
    assert parse(response)["error"]["code"] == "UNAUTHORIZED"


def test_role_without_access_returns_403():
    event = api_event("GET", "/inventory", role="donor")
    from handlers import inventory

    response = inventory.lambda_handler(event, None)

    assert response["statusCode"] == 403
    assert parse(response)["error"]["code"] == "FORBIDDEN"


def test_unknown_path_returns_404():
    response = donations.lambda_handler(
        api_event("GET", "/unknown", role="admin"), None
    )

    assert response["statusCode"] == 404
    assert parse(response)["error"]["code"] == "NOT_FOUND"


def test_wrong_method_returns_405():
    response = donations.lambda_handler(
        api_event("DELETE", "/donations", role="admin"), None
    )

    assert response["statusCode"] == 405
    assert parse(response)["error"]["code"] == "METHOD_NOT_ALLOWED"


def test_validation_error_lists_fields():
    event = api_event(
        "POST",
        "/donations",
        role="donor",
        body={"category": "blanket", "quantity": 0, "condition": "new"},
    )

    response = donations.lambda_handler(event, None)
    body = parse(response)

    assert response["statusCode"] == 400
    assert body["error"]["code"] == "VALIDATION_ERROR"
    fields = {detail["field"] for detail in body["error"]["details"]}
    assert any(field.endswith("quantity") for field in fields)
    assert any(field.endswith(("center_id", "CenterId")) for field in fields)


def test_invalid_json_returns_400():
    event = api_event("POST", "/donations", role="donor")
    event["body"] = "{not json"

    response = donations.lambda_handler(event, None)

    assert response["statusCode"] == 400
    assert parse(response)["error"]["code"] == "VALIDATION_ERROR"


def test_success_envelope_and_request_id(monkeypatch):
    class StubService:
        def list(self, identity, **kwargs):
            return [], None

    monkeypatch.setattr(donations, "_service", StubService())

    response = donations.lambda_handler(
        api_event("GET", "/donations", role="donor"), None
    )
    body = parse(response)

    assert response["statusCode"] == 200
    assert body["data"] == []
    assert body["requestId"] == "test-request-id"
    assert response["headers"]["Access-Control-Allow-Origin"]


def test_dashboard_requires_a_role():
    response = dashboard.lambda_handler(api_event("GET", "/dashboard/summary"), None)

    assert response["statusCode"] == 401


def test_dev_header_auth_is_refused_when_disabled(monkeypatch):
    from common.config import get_settings

    monkeypatch.setenv("ALLOW_DEV_AUTH", "false")
    get_settings.cache_clear()

    event = api_event("GET", "/donations")
    event["headers"].update(
        {"x-dev-user-id": "dev-1", "x-dev-user-role": "admin"}
    )

    response = donations.lambda_handler(event, None)

    assert response["statusCode"] == 401
    get_settings.cache_clear()


def test_dev_header_auth_works_locally(monkeypatch):
    event = api_event("GET", "/donations")
    event["headers"].update(
        {"x-dev-user-id": "dev-1", "x-dev-user-role": "donor"}
    )

    class StubService:
        def list(self, identity, **kwargs):
            return [], None

    monkeypatch.setattr(donations, "_service", StubService())
    response = donations.lambda_handler(event, None)

    assert response["statusCode"] == 200
