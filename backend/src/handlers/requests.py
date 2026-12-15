"""HTTP handlers for shelter requests."""

from __future__ import annotations

from typing import Any, Mapping

from common.responses import HandlerResult
from common.router import ApiRequest, Router, handle as handle_event
from models.enums import Role
from models.schemas import ShelterRequestCreate
from repositories.base import decode_cursor
from repositories.notifications import (
    ActivityRepository,
    NotificationPreferenceRepository,
    NotificationRepository,
)
from services.notification_service import NotificationService
from services.requests import RequestService

router = Router("requests")
_service: RequestService | None = None


def service() -> RequestService:
    global _service
    if _service is None:
        _service = RequestService(
            notifications=NotificationService(
                notifications=NotificationRepository(),
                activity=ActivityRepository(),
                preferences=NotificationPreferenceRepository(),
            )
        )
    return _service


@router.route("GET", "/requests", roles=(Role.ADMIN, Role.SHELTER))
def list_requests(request: ApiRequest) -> HandlerResult:
    items, next_cursor = service().list(
        request.identity,
        status=request.query.get("status") or None,
        limit=request.query_int("limit", 50),
        cursor=decode_cursor(request.query.get("cursor")),
    )
    return HandlerResult(items, meta={"nextCursor": next_cursor} if next_cursor else None)


@router.route("POST", "/requests", roles=(Role.SHELTER,))
def create_request(request: ApiRequest) -> HandlerResult:
    payload = request.require_body(ShelterRequestCreate)
    return HandlerResult(service().create(request.identity, payload), status_code=201)


@router.route("GET", "/requests/{requestId}", roles=(Role.ADMIN, Role.SHELTER))
def get_request(request: ApiRequest) -> HandlerResult:
    return HandlerResult(service().get(request.identity, request.path_params["requestId"]))


@router.route("POST", "/requests/{requestId}/approve", roles=(Role.ADMIN,))
def approve_request(request: ApiRequest) -> HandlerResult:
    return HandlerResult(service().approve(request.identity, request.path_params["requestId"]))


@router.route("POST", "/requests/{requestId}/receive", roles=(Role.SHELTER,))
def receive_request(request: ApiRequest) -> HandlerResult:
    return HandlerResult(service().receive(request.identity, request.path_params["requestId"]))


def lambda_handler(event: Mapping[str, Any], context: Any = None) -> dict[str, Any]:
    return handle_event(router, event, context)
