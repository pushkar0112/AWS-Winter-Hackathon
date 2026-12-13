"""HTTP handlers for deliveries."""

from __future__ import annotations

from typing import Any, Mapping

from common.responses import HandlerResult
from common.router import ApiRequest, Router, handle as handle_event
from models.enums import Role
from repositories.base import decode_cursor
from services.deliveries import DeliveryService

router = Router("deliveries")
_service: DeliveryService | None = None


def service() -> DeliveryService:
    global _service
    if _service is None:
        _service = DeliveryService()
    return _service


@router.route("GET", "/deliveries", roles=(Role.ADMIN, Role.SHELTER, Role.VOLUNTEER))
def list_deliveries(request: ApiRequest) -> HandlerResult:
    items, next_cursor = service().list(
        request.identity,
        status=request.query.get("status") or None,
        limit=request.query_int("limit", 50),
        cursor=decode_cursor(request.query.get("cursor")),
    )
    return HandlerResult(items, meta={"nextCursor": next_cursor} if next_cursor else None)


@router.route("GET", "/deliveries/{deliveryId}", roles=(Role.ADMIN, Role.SHELTER, Role.VOLUNTEER))
def get_delivery(request: ApiRequest) -> HandlerResult:
    return HandlerResult(service().get(request.identity, request.path_params["deliveryId"]))


@router.route("POST", "/deliveries/{deliveryId}/confirm", roles=(Role.SHELTER,))
def confirm_delivery(request: ApiRequest) -> HandlerResult:
    return HandlerResult(
        service().confirm(request.identity, request.path_params["deliveryId"])
    )


def lambda_handler(event: Mapping[str, Any], context: Any = None) -> dict[str, Any]:
    return handle_event(router, event, context)
