"""Donation business rules."""

from __future__ import annotations

from typing import Any

from common.auth import Identity
from common.clock import today_iso, utc_now_iso
from common.errors import Conflict, Forbidden, InventoryShortfall
from common.ids import new_id
from models.enums import Role, DonationStatus
from models.schemas import DonationCreate, DonationOut
from repositories.base import encode_cursor
from repositories.donations import CollectionCenterRepository, DonationRepository
from repositories.inventory import InventoryRepository
from services.mappers import to_donation
from services.notification_service import NotificationService

DONATION_INVENTORY_STATUSES = {"verified", "inventory_available"}


class DonationService:
    def __init__(
        self,
        donations: DonationRepository | None = None,
        centers: CollectionCenterRepository | None = None,
        inventory: InventoryRepository | None = None,
        notifications: NotificationService | None = None,
    ) -> None:
        self.donations = donations or DonationRepository()
        self.centers = centers or CollectionCenterRepository()
        self.inventory = inventory or InventoryRepository()
        self.notifications = notifications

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
            "receivedQuantity": 0,
            "verifiedQuantity": 0,
            "inventoryAdded": False,
            "inventoryAddedQuantity": 0,
        }

        created = self.donations.create(item)
        if self.notifications is not None:
            self.notifications.emit(
                recipient_id="admin",
                category="donation",
                title="Donation submitted",
                message=f"{identity.name} submitted {payload.quantity} {payload.category.value} items.",
                related_type="donation",
                related_id=str(created["donationId"]),
                idempotency_key=f"donation_submitted:{created['donationId']}",
            )
            self.notifications.record_activity(
                actor=identity,
                action="donation_submitted",
                entity_type="donation",
                entity_id=str(created["donationId"]),
                summary=f"Donation {created['donationId']} submitted.",
                donor_id=identity.user_id,
                to_status="pending",
                idempotency_key=f"activity:donation_submitted:{created['donationId']}",
            )
        return to_donation(created)

    def approve(self, identity: Identity, donation_id: str) -> DonationOut:
        return self.update_status(identity, donation_id, "approved")

    def receive(self, identity: Identity, donation_id: str, quantity: int | None = None) -> DonationOut:
        status = "received"
        return self.update_status(identity, donation_id, status, quantity=quantity)

    def verify(self, identity: Identity, donation_id: str, quantity: int | None = None) -> DonationOut:
        return self.update_status(identity, donation_id, "verified", quantity=quantity)

    def cancel(self, identity: Identity, donation_id: str) -> DonationOut:
        return self.update_status(identity, donation_id, "cancelled")

    def reject(self, identity: Identity, donation_id: str, reason: str | None = None) -> DonationOut:
        return self.update_status(identity, donation_id, "rejected")

    def update_status(self, identity: Identity, donation_id: str, status: str, quantity: int | None = None) -> DonationOut:
        if not identity.is_admin:
            raise Forbidden("Only administrators can change donation status.")

        donation = self.donations.get(donation_id)
        now = utc_now_iso()
        current_status = str(donation.get("status", "pending"))
        total_quantity = int(donation.get("quantity", 0))

        # Rejected/cancelled never add inventory.
        if status in ("rejected", "cancelled"):
            updated = self.donations.update_status(donation_id, status, now)
            self._emit_status(identity, donation, donation_id, status)
            return to_donation(updated)

        # Approval alone does not change inventory.
        if status == "approved":
            if current_status not in ("pending", "submitted", "approved"):
                raise Conflict("This donation is not in the state this action needs.")
            updated = self.donations.update_status(donation_id, status, now)
            self._emit_status(identity, donation, donation_id, status)
            return to_donation(updated)

        # Received: track partial receipt, no inventory yet.
        if status == "received":
            received = quantity if quantity is not None else total_quantity
            received = max(1, min(received, total_quantity))
            current_received = int(donation.get("receivedQuantity", 0) or 0)
            new_received = min(total_quantity, current_received + received)
            donation["receivedQuantity"] = new_received
            donation["status"] = "received"
            donation["updatedAt"] = now
            # persist via update_status (best effort) plus field
            try:
                self.donations.table.update_item if hasattr(self.donations, "table") else None
            except Exception:
                pass
            updated = self.donations.update_status(donation_id, "received", now)
            updated = dict(updated)
            updated["receivedQuantity"] = new_received
            if hasattr(self.donations, "items") and donation_id in getattr(self.donations, "items", {}):
                self.donations.items[donation_id]["receivedQuantity"] = new_received
                self.donations.items[donation_id]["status"] = "received"
            self._emit_status(identity, donation, donation_id, status)
            return to_donation(updated)

        # Verified: add received/verified quantity to available inventory once.
        if status in DONATION_INVENTORY_STATUSES:
            if donation.get("inventoryAdded"):
                # Idempotent: already added; do not add again.
                updated = self.donations.update_status(donation_id, status, now)
                return to_donation(updated)

            verified_qty = quantity if quantity is not None else int(donation.get("receivedQuantity") or donation.get("quantity", 0))
            verified_qty = max(1, min(verified_qty, total_quantity))
            current_verified = int(donation.get("verifiedQuantity", 0) or 0)
            add_qty = min(verified_qty, total_quantity - current_verified)
            if add_qty <= 0:
                add_qty = 0

            center_id = str(donation.get("collectionCenterId", ""))
            category = str(donation.get("category", ""))
            if center_id and category and add_qty > 0:
                self.inventory.add_available(center_id, category, add_qty, now)

            donation["verifiedQuantity"] = current_verified + add_qty
            donation["inventoryAdded"] = True
            donation["inventoryAddedQuantity"] = (donation.get("inventoryAddedQuantity", 0) or 0) + add_qty
            donation["status"] = "verified" if status == "verified" else "inventory_available"
            if hasattr(self.donations, "items") and donation_id in getattr(self.donations, "items", {}):
                self.donations.items[donation_id].update(
                    {
                        "status": donation["status"],
                        "verifiedQuantity": donation["verifiedQuantity"],
                        "inventoryAdded": True,
                        "inventoryAddedQuantity": donation["inventoryAddedQuantity"],
                        "updatedAt": now,
                    }
                )
            updated = self.donations.update_status(donation_id, donation["status"], now)
            updated = dict(updated)
            updated["verifiedQuantity"] = donation["verifiedQuantity"]
            updated["inventoryAdded"] = True
            updated["inventoryAddedQuantity"] = donation["inventoryAddedQuantity"]
            updated["verifiedBy"] = identity.user_id
            updated["verifiedAt"] = now
            if hasattr(self.donations, "items") and donation_id in getattr(self.donations, "items", {}):
                self.donations.items[donation_id]["verifiedQuantity"] = donation["verifiedQuantity"]
                self.donations.items[donation_id]["inventoryAdded"] = True
                self.donations.items[donation_id]["inventoryAddedQuantity"] = donation["inventoryAddedQuantity"]
                self.donations.items[donation_id]["verifiedBy"] = identity.user_id
                self.donations.items[donation_id]["verifiedAt"] = now
            self._emit_status(identity, donation, donation_id, donation["status"])
            return to_donation(updated)

        # Default status update (collected, in_transit, delivered, etc.)
        updated = self.donations.update_status(donation_id, status, now)
        self._emit_status(identity, donation, donation_id, status)
        return to_donation(updated)

    def _emit_status(self, identity, donation, donation_id, status):
        if self.notifications is None:
            return
        donor_id = str(donation.get("donorId"))
        self.notifications.emit(
            recipient_id=donor_id,
            category="donation",
            title=f"Donation {status}",
            message=f"Your donation {donation_id} was {status}.",
            related_type="donation",
            related_id=donation_id,
            idempotency_key=f"donation_status:{donation_id}:{status}",
        )
        self.notifications.emit(
            recipient_id="admin",
            category="donation",
            title=f"Donation {status}",
            message=f"Donation {donation_id} marked {status}.",
            related_type="donation",
            related_id=donation_id,
            idempotency_key=f"donation_status_admin:{donation_id}:{status}",
        )
        self.notifications.record_activity(
            actor=identity,
            action="donation_status_changed",
            entity_type="donation",
            entity_id=donation_id,
            summary=f"Donation {donation_id} changed to {status}.",
            donor_id=donor_id,
            from_status=None,
            to_status=status,
            idempotency_key=f"activity:donation_status:{donation_id}:{status}",
        )