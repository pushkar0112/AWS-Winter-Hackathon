"""HTTP handlers for shelters."""

from __future__ import annotations

from typing import Any, Mapping

from common.responses import HandlerResult
from common.router import ApiRequest, Router, handle as handle_event
from models.enums import Role
from services.shelters import ShelterService

router = Router("shelters")
_service: ShelterService | None = None


def service() -> ShelterService:
    global _service
    if _service is None:
        _service = ShelterService()
    return _service


@router.route("GET", "/shelters/me", roles=(Role.SHELTER,))
def current_shelter(request: ApiRequest) -> HandlerResult:
    return HandlerResult(service().current_shelter(request.identity))


@router.route("GET", "/shelters", roles=(Role.ADMIN,))
def list_shelters(request: ApiRequest) -> HandlerResult:
    return HandlerResult(service().list(request.identity))


@router.route("GET", "/shelters/{shelterId}", roles=(Role.ADMIN, Role.SHELTER))
def get_shelter(request: ApiRequest) -> HandlerResult:
    return HandlerResult(service().get(request.identity, request.path_params["shelterId"]))


def lambda_handler(event: Mapping[str, Any], context: Any = None) -> dict[str, Any]:
    return handle_event(router, event, context)
