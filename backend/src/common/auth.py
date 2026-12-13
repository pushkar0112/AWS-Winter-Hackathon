"""Identity and role extraction.

API Gateway validates the JWT signature, issuer, audience and expiry before a
request reaches Lambda. This module adds defence in depth: it re-checks the
claims that matter, then resolves the role from Cognito groups.

A role in ``custom:role`` is only trusted when an operator enables
``ALLOW_CUSTOM_ROLE_CLAIM``. Registration lets a new user set that attribute,
so trusting it by default would let a user grant themself the admin role.
"""

from __future__ import annotations

from dataclasses import dataclass, field
from typing import Any, Mapping

from common.clock import utc_now
from common.config import get_settings
from common.errors import Forbidden, SessionExpired, Unauthorized
from models.enums import Role

_ROLE_ALIASES: dict[str, Role] = {
    "admin": Role.ADMIN,
    "admins": Role.ADMIN,
    "administrator": Role.ADMIN,
    "relief-admin": Role.ADMIN,
    "relief_admin": Role.ADMIN,
    "donor": Role.DONOR,
    "donors": Role.DONOR,
    "volunteer": Role.VOLUNTEER,
    "volunteers": Role.VOLUNTEER,
    "shelter": Role.SHELTER,
    "shelters": Role.SHELTER,
    "shelter-coordinator": Role.SHELTER,
    "shelter_coordinator": Role.SHELTER,
}


@dataclass(frozen=True)
class Identity:
    user_id: str
    role: Role
    name: str
    email: str | None = None
    shelter_id: str | None = None
    claims: Mapping[str, Any] = field(default_factory=dict)

    @property
    def is_admin(self) -> bool:
        return self.role is Role.ADMIN

    def require_shelter(self) -> str:
        """Return the caller's shelter id, or refuse the request."""

        if not self.shelter_id:
            raise Forbidden("Your account is not linked to a shelter.")
        return self.shelter_id


def _normalise_groups(value: Any) -> list[str]:
    if isinstance(value, str):
        return [part.strip() for part in value.split(",") if part.strip()]
    if isinstance(value, (list, tuple)):
        return [str(part).strip() for part in value if str(part).strip()]
    return []


def resolve_role(claims: Mapping[str, Any], *, allow_custom_role_claim: bool = False) -> Role | None:
    """Return the role from Cognito groups. Groups win over any attribute."""

    for group in _normalise_groups(claims.get("cognito:groups")):
        role = _ROLE_ALIASES.get(group.lower())
        if role:
            return role

    if allow_custom_role_claim:
        explicit = claims.get("custom:role")
        if isinstance(explicit, str):
            return _ROLE_ALIASES.get(explicit.strip().lower())

    return None


def _claims_from_event(event: Mapping[str, Any]) -> dict[str, Any]:
    request_context = event.get("requestContext") or {}
    authorizer = request_context.get("authorizer") or {}

    if isinstance(authorizer.get("jwt"), Mapping):
        claims = authorizer["jwt"].get("claims") or {}
        if isinstance(claims, Mapping):
            return dict(claims)

    if isinstance(authorizer.get("claims"), Mapping):
        return dict(authorizer["claims"])

    if "sub" in authorizer:
        return dict(authorizer)

    return {}


def _dev_claims(event: Mapping[str, Any]) -> dict[str, Any]:
    """Header identity for local runs only. Never enabled by the SAM template."""

    headers = event.get("headers") or {}
    lowered = {str(key).lower(): value for key, value in headers.items()}
    user_id = lowered.get("x-dev-user-id")
    role = lowered.get("x-dev-user-role")
    if not user_id or not role:
        return {}

    return {
        "sub": str(user_id),
        # A local run mimics a real token: the role arrives as a group.
        "cognito:groups": [str(role)],
        "custom:role": str(role),
        "name": lowered.get("x-dev-user-name") or str(user_id),
        "email": lowered.get("x-dev-user-email"),
        "custom:shelterId": lowered.get("x-dev-shelter-id"),
    }


def _validate_authorizer_claims(claims: Mapping[str, Any]) -> None:
    """Re-check the claims API Gateway already validated.

    Only values present in the token are checked, so the local dev claims
    (which have no issuer or expiry) keep working when dev auth is on.
    """

    settings = get_settings()

    token_use = claims.get("token_use")
    if token_use is not None and token_use not in ("id", "access"):
        raise Unauthorized("This token is not an Amazon Cognito user token.")

    issuer = claims.get("iss")
    if settings.cognito_issuer and issuer and str(issuer) != settings.cognito_issuer:
        raise Unauthorized("This token comes from another user pool.")

    if settings.cognito_client_id:
        audience = claims.get("aud")
        if isinstance(audience, (list, tuple)):
            audience_ok = settings.cognito_client_id in [str(item) for item in audience]
        else:
            audience_ok = str(audience) == settings.cognito_client_id
        client_matches = str(claims.get("client_id", "")) == settings.cognito_client_id
        if not audience_ok and not client_matches:
            raise Unauthorized("This token is not for this application.")

    expires_at = claims.get("exp")
    if expires_at is not None:
        try:
            deadline = float(expires_at)
        except (TypeError, ValueError) as exc:
            raise Unauthorized("This token has no valid expiry time.") from exc
        if utc_now().timestamp() >= deadline:
            raise SessionExpired()


def get_identity(event: Mapping[str, Any]) -> Identity:
    settings = get_settings()

    claims = _claims_from_event(event)
    if claims:
        _validate_authorizer_claims(claims)
    elif settings.dev_auth_enabled:
        claims = _dev_claims(event)

    user_id = claims.get("sub") or claims.get("username")
    if not user_id:
        raise Unauthorized()

    role = resolve_role(
        claims, allow_custom_role_claim=settings.allow_custom_role_claim
    )
    if role is None:
        raise Forbidden(
            "Your account has no Blanket Run role. Ask a coordinator to assign one."
        )

    email = claims.get("email")
    name = (
        claims.get("name")
        or claims.get("cognito:username")
        or (email.split("@")[0] if isinstance(email, str) else None)
        or str(user_id)
    )

    shelter_id = claims.get("custom:shelterId") or claims.get("custom:shelter_id")
    if isinstance(shelter_id, str):
        shelter_id = shelter_id.strip() or None
    else:
        shelter_id = None

    return Identity(
        user_id=str(user_id),
        role=role,
        name=str(name),
        email=str(email) if isinstance(email, str) else None,
        shelter_id=shelter_id,
        claims=claims,
    )
