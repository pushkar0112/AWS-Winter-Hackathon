"""HTTP handlers for donations and collection centers."""

from __future__ import annotations

from typing import Any, Mapping

from common.responses import HandlerResult
from common.router import ApiRequest, Router, handle as handle_event
from models.enums import Role
from models.schemas import (
    DonationCreate,
    DonationStatusUpdate,
    UploadConfirmRequest,
    UploadRequest,
)
from repositories.base import decode_cursor
from services.donations import DonationService
from repositories.notifications import (
    ActivityRepository,
    NotificationPreferenceRepository,
    NotificationRepository,
)
from services.notification_service import NotificationService
from services.uploads import UploadService

router = Router("donations")
_service: DonationService | None = None
_upload_service: UploadService | None = None


def service() -> DonationService:
    global _service
    if _service is None:
        from repositories.inventory import InventoryRepository

        _service = DonationService(
            inventory=InventoryRepository(),
            notifications=NotificationService(
                notifications=NotificationRepository(),
                activity=ActivityRepository(),
                preferences=NotificationPreferenceRepository(),
            )
        )
    return _service


def upload_service() -> UploadService:
    global _upload_service
    if _upload_service is None:
        _upload_service = UploadService()
    return _upload_service


@router.route("GET", "/donations", roles=(Role.ADMIN, Role.DONOR))
def list_donations(request: ApiRequest) -> HandlerResult:
    items, next_cursor = service().list(
        request.identity,
        status=request.query.get("status") or None,
        limit=request.query_int("limit", 50),
        cursor=decode_cursor(request.query.get("cursor")),
    )
    return HandlerResult(items, meta={"nextCursor": next_cursor} if next_cursor else None)


@router.route("POST", "/donations", roles=(Role.ADMIN, Role.DONOR))
def create_donation(request: ApiRequest) -> HandlerResult:
    payload = request.require_body(DonationCreate)
    return HandlerResult(service().create(request.identity, payload), status_code=201)


@router.route("POST", "/donations/upload-url", roles=(Role.ADMIN, Role.DONOR))
def create_upload_urls(request: ApiRequest) -> HandlerResult:
    payload = request.require_body(UploadRequest)
    return HandlerResult(
        upload_service().create_upload_targets(request.identity, payload),
        status_code=201,
    )


@router.route(
    "POST",
    "/donations/{donationId}/confirm-upload",
    roles=(Role.ADMIN, Role.DONOR),
)
def confirm_upload(request: ApiRequest) -> HandlerResult:
    payload = request.require_body(UploadConfirmRequest)
    return HandlerResult(
        upload_service().confirm_upload(
            request.identity,
            request.path_params["donationId"],
            payload,
        )
    )


@router.route("GET", "/donations/{donationId}/images", roles=(Role.ADMIN, Role.DONOR))
def list_donation_images(request: ApiRequest) -> HandlerResult:
    return HandlerResult(
        upload_service().images(
            request.identity, request.path_params["donationId"]
        )
    )


@router.route("GET", "/donations/{donationId}", roles=(Role.ADMIN, Role.DONOR))
def get_donation(request: ApiRequest) -> HandlerResult:
    return HandlerResult(service().get(request.identity, request.path_params["donationId"]))


@router.route("PATCH", "/donations/{donationId}", roles=(Role.ADMIN,))
def update_donation(request: ApiRequest) -> HandlerResult:
    payload = request.require_body(DonationStatusUpdate)
    return HandlerResult(
        service().update_status(
            request.identity,
            request.path_params["donationId"],
            payload.status.value,
        )
    )


@router.route("POST", "/donations/{donationId}/approve", roles=(Role.ADMIN,))
def approve_donation(request: ApiRequest) -> HandlerResult:
    return HandlerResult(service().approve(request.identity, request.path_params["donationId"]))


@router.route("POST", "/donations/{donationId}/receive", roles=(Role.ADMIN,))
def receive_donation(request: ApiRequest) -> HandlerResult:
    quantity = None
    if isinstance(request.body, dict):
        quantity = request.body.get("quantity")
    return HandlerResult(service().receive(request.identity, request.path_params["donationId"], quantity))


@router.route("POST", "/donations/{donationId}/verify", roles=(Role.ADMIN,))
def verify_donation(request: ApiRequest) -> HandlerResult:
    quantity = None
    if isinstance(request.body, dict):
        quantity = request.body.get("quantity")
    return HandlerResult(service().verify(request.identity, request.path_params["donationId"], quantity))


@router.route("POST", "/donations/{donationId}/cancel", roles=(Role.ADMIN, Role.DONOR))
def cancel_donation(request: ApiRequest) -> HandlerResult:
    return HandlerResult(service().cancel(request.identity, request.path_params["donationId"]))


@router.route("GET", "/collection-centers", roles=tuple(Role))
def list_collection_centers(request: ApiRequest) -> HandlerResult:
    return HandlerResult(service().list_collection_centers())


def lambda_handler(event: Mapping[str, Any], context: Any = None) -> dict[str, Any]:
    return handle_event(router, event, context)
