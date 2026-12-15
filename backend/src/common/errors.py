"""Application error types.

Services and repositories raise these. The router turns them into consistent
JSON error responses, so handlers stay free of HTTP plumbing.
"""

from __future__ import annotations

from typing import Any


class AppError(Exception):
    status_code: int = 500
    code: str = "INTERNAL_ERROR"
    default_message: str = "Something went wrong."

    def __init__(
        self,
        message: str | None = None,
        *,
        details: list[dict[str, Any]] | None = None,
    ) -> None:
        self.message = message or self.default_message
        self.details = details or []
        super().__init__(self.message)


class ValidationFailed(AppError):
    status_code = 400
    code = "VALIDATION_ERROR"
    default_message = "The request is not valid."


class Unauthorized(AppError):
    status_code = 401
    code = "UNAUTHORIZED"
    default_message = "Sign in is required."


class SessionExpired(Unauthorized):
    code = "SESSION_EXPIRED"
    default_message = "Your session has expired. Sign in again."


class Forbidden(AppError):
    status_code = 403
    code = "FORBIDDEN"
    default_message = "You do not have access to this resource."


class NotFound(AppError):
    status_code = 404
    code = "NOT_FOUND"
    default_message = "The requested resource was not found."


class Conflict(AppError):
    status_code = 409
    code = "CONFLICT"
    default_message = "The request conflicts with the current state."


class TaskAlreadyClaimed(Conflict):
    code = "TASK_ALREADY_CLAIMED"
    default_message = "Another volunteer already claimed this task."


class InventoryShortfall(Conflict):
    code = "INSUFFICIENT_INVENTORY"
    default_message = "Not enough stock is available to reserve this request."


class RequestNotPending(Conflict):
    code = "REQUEST_NOT_PENDING"
    default_message = "This request is no longer pending."


class RecommendationNotPending(Conflict):
    code = "RECOMMENDATION_NOT_PENDING"
    default_message = "This recommendation is no longer pending."


class UploadNotFound(NotFound):
    code = "UPLOAD_NOT_FOUND"
    default_message = "One or more images were not uploaded."


class StorageNotConfigured(AppError):
    status_code = 503
    code = "STORAGE_NOT_CONFIGURED"
    default_message = "Image storage is not configured."


class MethodNotAllowed(AppError):
    status_code = 405
    code = "METHOD_NOT_ALLOWED"
    default_message = "This method is not supported for the route."
