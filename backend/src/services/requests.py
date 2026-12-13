"""Shelter request rules, approval and receipt confirmation."""

from __future__ import annotations

from typing import Any

from common.auth import Identity
from common.clock import today_iso, utc_now_iso
from common.errors import AppError, Conflict, Forbidden, InventoryShortfall
from common.logging import get_logger
from common.ids import new_id
from models.enums import Role
from models.schemas import RequestDecisionOut, ShelterRequestCreate, ShelterRequestOut
from repositories.base import encode_cursor
from repositories.inventory import InventoryRepository
from repositories.requests import RequestRepository
from repositories.shelters import ShelterRepository
from services.mappers import to_request

logger = get_logger("blanketrun.requests")


class RequestService:
    def __init__(
        self,
        requests: RequestRepository | None = None,
        shelters: ShelterRepository | None = None,
        inventory: InventoryRepository | None = None,
    ) -> None:
        self.requests = requests or RequestRepository()
        self.shelters = shelters or ShelterRepository()
        self.inventory = inventory or InventoryRepository()

    def list(
        self,
        identity: Identity,
        *,
        status: str | None = None,
        limit: int = 50,
        cursor: dict[str, Any] | None = None,
    ) -> tuple[list[ShelterRequestOut], str | None]:
        if identity.is_admin:
            shelter_id = None
        elif identity.role is Role.SHELTER:
            shelter_id = identity.require_shelter()
        else:
            raise Forbidden("Only shelters and administrators can view requests.")

        items, last_key = self.requests.list(
            shelter_id=shelter_id,
            status=status,
            limit=limit,
            cursor=cursor,
        )
        return [to_request(item) for item in items], encode_cursor(last_key)

    def get(self, identity: Identity, request_id: str) -> ShelterRequestOut:
        item = self.requests.get(request_id)
        self._assert_can_view(identity, item)
        return to_request(item)

    def create(self, identity: Identity, payload: ShelterRequestCreate) -> ShelterRequestOut:
        if identity.role is not Role.SHELTER:
            raise Forbidden("Only shelters can create supply requests.")

        shelter_id = identity.require_shelter()
        shelter = self.shelters.get(shelter_id)
        now = utc_now_iso()

        item = {
            "requestId": new_id("REQ"),
            "shelterId": shelter_id,
            "shelterName": str(shelter.get("name", "")),
            "category": payload.category.value,
            "quantity": payload.quantity,
            "urgency": payload.urgency.value,
            "status": "pending",
            "createdAt": today_iso(),
            "neededBy": payload.needed_by,
            "notes": payload.notes,
            "createdBy": identity.user_id,
            "createdAtTimestamp": now,
            "updatedAt": now,
        }

        created = self.requests.create(item)
        self.shelters.adjust_open_requests(shelter_id, 1)
        return to_request(created)

    def approve(self, identity: Identity, request_id: str) -> RequestDecisionOut:
        if not identity.is_admin:
            raise Forbidden("Only administrators can approve requests.")

        request = self.requests.get(request_id)
        if request.get("status") != "pending":
            raise Conflict("This request is no longer pending.")

        category = str(request.get("category", ""))
        quantity = int(request.get("quantity", 0))

        rows = [
            row
            for row in self.inventory.list_all()
            if str(row.get("category")) == category and int(row.get("available", 0)) >= quantity
        ]
        if not rows:
            raise InventoryShortfall()

        row = max(rows, key=lambda item: int(item.get("available", 0)))
        center_id = str(row["centerId"])
        center_name = str(row.get("center", center_id))

        self.requests.approve_with_reservation(
            request_id=request_id,
            center_id=center_id,
            center_name=center_name,
            category=category,
            quantity=quantity,
            updated_at=utc_now_iso(),
        )
        self.shelters.adjust_open_requests(str(request.get("shelterId", "")), -1)

        updated = self.requests.get(request_id)
        return RequestDecisionOut(
            request=to_request(updated),
            inventory_center=center_name,
            reserved_quantity=quantity,
        )

    def receive(self, identity: Identity, request_id: str) -> ShelterRequestOut:
        if identity.role is not Role.SHELTER:
            raise Forbidden("Only the shelter can confirm receipt.")

        shelter_id = identity.require_shelter()
        request = self.requests.get(request_id)
        if request.get("shelterId") != shelter_id:
            raise Forbidden("You can only confirm your own shelter's allocations.")

        updated = self.requests.transition(
            request_id,
            from_status="approved",
            to_status="fulfilled",
            updated_at=utc_now_iso(),
        )

        center_id = request.get("allocatedCenterId")
        quantity = int(request.get("quantity", 0))
        category = str(request.get("category", ""))
        if center_id:
            try:
                self.inventory.mark_distributed(
                    str(center_id), category, quantity, utc_now_iso()
                )
            except AppError as error:
                # The request is already fulfilled. Log the stock mismatch for
                # the operations team instead of failing the confirmation.
                logger.warning(
                    "reservation_release_failed",
                    extra={
                        "request_id": request_id,
                        "center_id": center_id,
                        "category": category,
                        "reason": error.code,
                    },
                )
        return to_request(updated)

    def _assert_can_view(self, identity: Identity, item: dict[str, Any]) -> None:
        if identity.is_admin:
            return
        if identity.role is Role.SHELTER and item.get("shelterId") == identity.shelter_id:
            return
        raise Forbidden("You can only view your own shelter's requests.")
