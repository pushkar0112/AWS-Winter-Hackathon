"""Donation business rules."""

from __future__ import annotations

from typing import Any

from common.auth import Identity
from common.clock import today_iso, utc_now_iso
from common.errors import Forbidden
from common.ids import new_id
from models.enums import Role
from models.schemas import DonationCreate, DonationOut
from repositories.base import encode_cursor
from repositories.donations import CollectionCenterRepository, DonationRepository
from services.mappers import to_center, to_donation


class DonationService:
    def __init__(
        self,
        donations: DonationRepository | None = None,
        centers: CollectionCenterRepository | None = None,
    ) -> None:
        self.donations = donations or DonationRepository()
        self.centers = centers or CollectionCenterRepository()

    def list(
        self,
        identity: Identity,
        *,
        status: str | None = None,
        limit: int = 50,
        cursor: dict[str, Any] | None = None,
    ) -> tuple[list[DonationOut], str | None]:
        if identity.role is Role.ADMIN:
            donor_id = None
        elif identity.role is Role.DONOR:
            donor_id = identity.user_id
        else:
            raise Forbidden("Only donors and administrators can view donations.")

        items, last_key = self.donations.list(
            donor_id=donor_id,
            status=status,
            limit=limit,
            cursor=cursor,
        )
        return [to_donation(item) for item in items], encode_cursor(last_key)

    def get(self, identity: Identity, donation_id: str) -> DonationOut:
        item = self.donations.get(donation_id)
        if not identity.is_admin and item.get("donorId") != identity.user_id:
            raise Forbidden("You can only view your own donations.")
        return to_donation(item)

    def create(self, identity: Identity, payload: DonationCreate) -> DonationOut:
        if identity.role not in (Role.DONOR, Role.ADMIN):
            raise Forbidden("Only donors can register donations.")

        center = self.centers.get(payload.collection_center_id)
        now = utc_now_iso()

        item = {
            "donationId": new_id("DON"),
            "donorId": identity.user_id,
            "donorName": identity.name,
            "category": payload.category.value,
            "quantity": payload.quantity,
            "condition": payload.condition.value,
            "status": "pending",
            "collectionCenterId": str(center["centerId"]),
            "collectionCenter": str(center.get("name", "")),
            "shelterName": None,
            "createdAt": today_iso(),
            "photoCount": 0,
            "photoKeys": [],
            "notes": payload.notes,
            "createdBy": identity.user_id,
            "createdAtTimestamp": now,
            "updatedAt": now,
        }

        return to_donation(self.donations.create(item))

    def update_status(self, identity: Identity, donation_id: str, status: str) -> DonationOut:
        if not identity.is_admin:
            raise Forbidden("Only administrators can change donation status.")
        updated = self.donations.update_status(donation_id, status, utc_now_iso())
        return to_donation(updated)

    def list_collection_centers(self):
        return [to_center(item) for item in self.centers.list()]
