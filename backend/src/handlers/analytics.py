"""HTTP handler for impact analytics."""

from __future__ import annotations

from typing import Any, Mapping

from common.responses import HandlerResult
from common.router import ApiRequest, Router, handle as handle_event
from models.enums import Role
from models.schemas import AnalyticsReportOut
from services.analytics import AnalyticsService

router = Router("analytics")
_service: AnalyticsService | None = None


def service() -> AnalyticsService:
    global _service
    if _service is None:
        _service = AnalyticsService()
    return _service


@router.route("GET", "/analytics", roles=tuple(Role))
def get_analytics(request: ApiRequest) -> HandlerResult:
    preset = request.query.get("range") or request.query.get("preset") or "30d"
    start = request.query.get("start")
    end = request.query.get("end")
    report = service().report(request.identity, preset=preset, start=start, end=end)
    return HandlerResult(report)


def lambda_handler(event: Mapping[str, Any], context: Any = None) -> dict[str, Any]:
    return handle_event(router, event, context)
