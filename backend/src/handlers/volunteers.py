"""HTTP handlers for the volunteer roster."""

from __future__ import annotations

from typing import Any, Mapping

from common.responses import HandlerResult
from common.router import ApiRequest, Router, handle as handle_event
from models.enums import Role
from services.volunteers import VolunteerService

router = Router("volunteers")
_service: VolunteerService | None = None


def service() -> VolunteerService:
    global _service
    if _service is None:
        _service = VolunteerService()
    return _service


@router.route("GET", "/volunteers", roles=(Role.ADMIN,))
def list_volunteers(request: ApiRequest) -> HandlerResult:
    return HandlerResult(service().list(request.identity))


def lambda_handler(event: Mapping[str, Any], context: Any = None) -> dict[str, Any]:
    return handle_event(router, event, context)
