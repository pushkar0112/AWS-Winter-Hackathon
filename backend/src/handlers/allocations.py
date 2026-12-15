"""HTTP handlers for allocation recommendations."""

from __future__ import annotations

from typing import Any, Mapping

from common.responses import HandlerResult
from common.router import ApiRequest, Router, handle as handle_event
from models.enums import Role
from models.schemas import AllocationDecisionInput, AllocationGenerateOut
from repositories.notifications import (
    ActivityRepository,
    NotificationPreferenceRepository,
    NotificationRepository,
)
from services.allocations import AllocationService
from services.notification_service import NotificationService

router = Router("allocations")
_service: AllocationService | None = None


def service() -> AllocationService:
    global _service
    if _service is None:
        _service = AllocationService(
            notifications=NotificationService(
                notifications=NotificationRepository(),
                activity=ActivityRepository(),
                preferences=NotificationPreferenceRepository(),
            )
        )
    return _service


@router.route("GET", "/allocations", roles=(Role.ADMIN,))
def list_recommendations(request: ApiRequest) -> HandlerResult:
    status = request.query.get("status") or None
    shelter_id = request.query.get("shelterId") or None
    return HandlerResult(service().list_recommendations(request.identity, status=status, shelter_id=shelter_id))


@router.route("POST", "/allocations/generate", roles=(Role.ADMIN,))
def generate_recommendations(request: ApiRequest) -> HandlerResult:
    return HandlerResult(service().generate(request.identity), status_code=201)


@router.route("GET", "/allocations/{recommendationId}", roles=(Role.ADMIN,))
def get_recommendation(request: ApiRequest) -> HandlerResult:
    return HandlerResult(service().get(request.identity, request.path_params["recommendationId"]))


@router.route("POST", "/allocations/{recommendationId}/approve", roles=(Role.ADMIN,))
def approve_recommendation(request: ApiRequest) -> HandlerResult:
    payload = AllocationDecisionInput.model_validate(request.body or {})
    quantity = payload.quantity
    return HandlerResult(
        service().approve(request.identity, request.path_params["recommendationId"], quantity=quantity)
    )


@router.route("POST", "/allocations/{recommendationId}/reject", roles=(Role.ADMIN,))
def reject_recommendation(request: ApiRequest) -> HandlerResult:
    payload = AllocationDecisionInput.model_validate(request.body or {})
    reason = payload.reason or request.query.get("reason") or ""
    return HandlerResult(
        service().reject(request.identity, request.path_params["recommendationId"], reason)
    )


def lambda_handler(event: Mapping[str, Any], context: Any = None) -> dict[str, Any]:
    return handle_event(router, event, context)
