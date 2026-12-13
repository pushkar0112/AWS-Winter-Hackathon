"""Token claim checks and role resolution.

API Gateway validates the JWT first. These tests cover the checks Lambda makes
again, and prove that a self-assigned custom:role cannot grant a role.
"""

from __future__ import annotations

import time

import pytest

from common.auth import get_identity, resolve_role
from common.config import get_settings
from common.errors import Forbidden, SessionExpired, Unauthorized
from handlers import donations
from models.enums import Role
from tests.conftest import api_event, parse

ISSUER = "https://cognito-idp.us-east-1.amazonaws.com/us-east-1_TESTPOOL"
CLIENT_ID = "testclientid123"


def claims_event(claims: dict, *, method: str = "GET", path: str = "/donations") -> dict:
    return {
        "httpMethod": method,
        "path": path,
        "headers": {},
        "requestContext": {"authorizer": {"claims": claims}},
    }


def base_claims(**overrides) -> dict:
    claims = {
        "sub": "user-1",
        "email": "maya@example.test",
        "cognito:username": "maya",
        "token_use": "id",
        "iss": ISSUER,
        "aud": CLIENT_ID,
        "exp": int(time.time()) + 3600,
        "cognito:groups": ["donor"],
    }
    claims.update(overrides)
    return claims


@pytest.fixture
def cognito_settings(monkeypatch: pytest.MonkeyPatch):
    monkeypatch.setenv("COGNITO_CLIENT_ID", CLIENT_ID)
    monkeypatch.setenv("COGNITO_ISSUER", ISSUER)
    get_settings.cache_clear()
    yield
    get_settings.cache_clear()


def test_groups_set_the_role_and_profile(cognito_settings):
    identity = get_identity(claims_event(base_claims()))

    assert identity.role is Role.DONOR
    assert identity.user_id == "user-1"
    assert identity.email == "maya@example.test"
    # The claims have no name attribute, so the email prefix is used.
    assert identity.name == "maya"


def test_group_names_are_case_insensitive(cognito_settings):
    identity = get_identity(claims_event(base_claims(**{"cognito:groups": ["Volunteers"]})))

    assert identity.role is Role.VOLUNTEER


def test_groups_can_arrive_as_a_comma_string(cognito_settings):
    identity = get_identity(
        claims_event(base_claims(**{"cognito:groups": "shelter,shelter-coordinator"}))
    )

    assert identity.role is Role.SHELTER


def test_self_assigned_custom_role_grants_nothing(cognito_settings):
    claims = base_claims(**{"cognito:groups": [], "custom:role": "admin"})

    with pytest.raises(Forbidden):
        get_identity(claims_event(claims))


def test_custom_role_is_used_only_when_enabled(monkeypatch, cognito_settings):
    monkeypatch.setenv("ALLOW_CUSTOM_ROLE_CLAIM", "true")
    get_settings.cache_clear()

    claims = base_claims(**{"cognito:groups": [], "custom:role": "admin"})

    assert get_identity(claims_event(claims)).role is Role.ADMIN


def test_group_role_wins_over_custom_role(monkeypatch, cognito_settings):
    monkeypatch.setenv("ALLOW_CUSTOM_ROLE_CLAIM", "true")
    get_settings.cache_clear()

    claims = base_claims(**{"cognito:groups": ["volunteer"], "custom:role": "admin"})

    assert get_identity(claims_event(claims)).role is Role.VOLUNTEER


def test_expired_token_is_rejected(cognito_settings):
    claims = base_claims(exp=int(time.time()) - 10)

    with pytest.raises(SessionExpired) as error:
        get_identity(claims_event(claims))

    assert error.value.code == "SESSION_EXPIRED"
    assert error.value.status_code == 401


def test_token_for_another_app_is_rejected(cognito_settings):
    claims = base_claims(aud="someotherclient")

    with pytest.raises(Unauthorized):
        get_identity(claims_event(claims))


def test_access_token_client_id_is_accepted(cognito_settings):
    claims = base_claims(token_use="access", client_id=CLIENT_ID)
    claims.pop("aud")

    assert get_identity(claims_event(claims)).role is Role.DONOR


def test_token_from_another_issuer_is_rejected(cognito_settings):
    claims = base_claims(iss="https://cognito-idp.us-east-1.amazonaws.com/us-east-1_OTHER")

    with pytest.raises(Unauthorized):
        get_identity(claims_event(claims))


def test_non_user_token_is_rejected(cognito_settings):
    with pytest.raises(Unauthorized):
        get_identity(claims_event(base_claims(token_use="guest")))


def test_expired_session_returns_401_from_the_handler(cognito_settings):
    event = claims_event(base_claims(exp=int(time.time()) - 10))
    event["requestContext"]["requestId"] = "expired-test"

    response = donations.lambda_handler(event, None)
    body = parse(response)

    assert response["statusCode"] == 401
    assert body["error"]["code"] == "SESSION_EXPIRED"


def test_missing_role_returns_403(cognito_settings):
    event = claims_event(base_claims(**{"cognito:groups": ["strangers"]}))

    response = donations.lambda_handler(event, None)

    assert response["statusCode"] == 403
    assert parse(response)["error"]["code"] == "FORBIDDEN"


def test_dev_auth_headers_skip_claim_checks(monkeypatch):
    monkeypatch.setenv("ENVIRONMENT", "local")
    monkeypatch.setenv("ALLOW_DEV_AUTH", "true")
    get_settings.cache_clear()

    event = api_event("GET", "/donations")
    event["headers"].update({"x-dev-user-id": "dev-1", "x-dev-user-role": "admin"})

    assert get_identity(event).role is Role.ADMIN


def test_resolve_role_ignores_unknown_groups():
    assert resolve_role({"cognito:groups": ["helpers"]}) is None
