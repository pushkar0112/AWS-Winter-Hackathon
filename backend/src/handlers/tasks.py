"""HTTP handlers for volunteer tasks."""

from __future__ import annotations

from typing import Any, Mapping

from common.responses import HandlerResult
from common.router import ApiRequest, Router, handle as handle_event
from models.enums import Role
from models.schemas import TaskStatusUpdate
from services.tasks import TaskService

router = Router("tasks")
_service: TaskService | None = None


def service() -> TaskService:
    global _service
    if _service is None:
        _service = TaskService()
    return _service


@router.route("GET", "/tasks", roles=(Role.ADMIN, Role.VOLUNTEER))
def list_tasks(request: ApiRequest) -> HandlerResult:
    return HandlerResult(service().list(request.identity))


@router.route("POST", "/tasks/{taskId}/claim", roles=(Role.VOLUNTEER,))
def claim_task(request: ApiRequest) -> HandlerResult:
    return HandlerResult(service().claim(request.identity, request.path_params["taskId"]))


@router.route("PATCH", "/tasks/{taskId}", roles=(Role.VOLUNTEER,))
def update_task(request: ApiRequest) -> HandlerResult:
    payload = request.require_body(TaskStatusUpdate)
    return HandlerResult(
        service().update_status(
            request.identity,
            request.path_params["taskId"],
            payload.status,
        )
    )


def lambda_handler(event: Mapping[str, Any], context: Any = None) -> dict[str, Any]:
    return handle_event(router, event, context)
