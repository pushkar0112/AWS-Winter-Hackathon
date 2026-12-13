"""HTTP handler for the role-scoped dashboard summary."""

from __future__ import annotations

from typing import Any, Mapping

from common.responses import HandlerResult
from common.router import ApiRequest, Router, handle as handle_event
from models.enums import Role
from services.dashboard import DashboardService

router = Router("dashboard")
_service: DashboardService | None = None


def service() -> DashboardService:
    global _service
    if _service is None:
        _service = DashboardService()
    return _service


@router.route("GET", "/dashboard/summary", roles=tuple(Role))
def dashboard_summary(request: ApiRequest) -> HandlerResult:
    return HandlerResult(service().summary(request.identity))


def lambda_handler(event: Mapping[str, Any], context: Any = None) -> dict[str, Any]:
    return handle_event(router, event, context)
