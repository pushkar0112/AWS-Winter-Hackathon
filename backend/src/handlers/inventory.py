"""HTTP handlers for inventory."""

from __future__ import annotations

from typing import Any, Mapping

from common.responses import HandlerResult
from common.router import ApiRequest, Router, handle as handle_event
from models.enums import Role
from services.inventory import InventoryService

router = Router("inventory")
_service: InventoryService | None = None


def service() -> InventoryService:
    global _service
    if _service is None:
        _service = InventoryService()
    return _service


@router.route("GET", "/inventory/summary", roles=(Role.ADMIN,))
def inventory_summary(request: ApiRequest) -> HandlerResult:
    return HandlerResult(service().summary(request.identity))


@router.route("GET", "/inventory", roles=(Role.ADMIN,))
def list_inventory(request: ApiRequest) -> HandlerResult:
    return HandlerResult(service().list_rows(request.identity))


def lambda_handler(event: Mapping[str, Any], context: Any = None) -> dict[str, Any]:
    return handle_event(router, event, context)
