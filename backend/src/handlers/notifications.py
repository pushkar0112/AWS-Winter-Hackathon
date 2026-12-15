"""HTTP handlers for notifications, preferences and activity."""

from __future__ import annotations

from typing import Any, Mapping

from common.responses import HandlerResult
from common.router import ApiRequest, Router, handle as handle_event
from models.enums import Role
from services.notification_service import NotificationService

router = Router("notifications")
_service: NotificationService | None = None


def service() -> NotificationService:
    global _service
    if _service is None:
        from repositories.notifications import (
            ActivityRepository,
            NotificationPreferenceRepository,
            NotificationRepository,
        )

        _service = NotificationService(
            notifications=NotificationRepository(),
            activity=ActivityRepository(),
            preferences=NotificationPreferenceRepository(),
        )
    return _service


@router.route("GET", "/notifications", roles=tuple(Role))
def list_notifications(request: ApiRequest) -> HandlerResult:
    unread_only = request.query.get("unreadOnly") == "true"
    limit = request.query_int("limit", 50)
    items, unread = service().list_notifications(
        request.identity, unread_only=unread_only, limit=limit
    )
    return HandlerResult({"items": items, "unreadCount": unread})


@router.route("GET", "/notifications/unread-count", roles=tuple(Role))
def unread_count(request: ApiRequest) -> HandlerResult:
    return HandlerResult({"unreadCount": service().unread_count(request.identity)})


@router.route("POST", "/notifications/{notificationId}/read", roles=tuple(Role))
def mark_read(request: ApiRequest) -> HandlerResult:
    return HandlerResult(
        service().mark_read(request.identity, request.path_params["notificationId"])
    )


@router.route("POST", "/notifications/read-all", roles=tuple(Role))
def mark_all_read(request: ApiRequest) -> HandlerResult:
    return HandlerResult({"updated": service().mark_all_read(request.identity)})


@router.route("GET", "/notifications/preferences", roles=tuple(Role))
def get_preferences(request: ApiRequest) -> HandlerResult:
    return HandlerResult(service().get_preferences(request.identity))


@router.route("PUT", "/notifications/preferences", roles=tuple(Role))
def update_preferences(request: ApiRequest) -> HandlerResult:
    categories = request.body.get("categories", [])
    if not isinstance(categories, list):
        from common.errors import ValidationFailed

        raise ValidationFailed("Categories must be a list.")
    return HandlerResult(service().update_preferences(request.identity, [str(item) for item in categories]))


@router.route("GET", "/activity", roles=tuple(Role))
def list_activity(request: ApiRequest) -> HandlerResult:
    limit = request.query_int("limit", 50)
    return HandlerResult({"items": service().list_activity(request.identity, limit=limit)})


def lambda_handler(event: Mapping[str, Any], context: Any = None) -> dict[str, Any]:
    return handle_event(router, event, context)