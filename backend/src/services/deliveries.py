"""Delivery read and confirm rules, scoped to the caller."""

from __future__ import annotations

from typing import Any

from common.auth import Identity
from common.clock import display_timestamp, utc_now_iso
from common.errors import Conflict, Forbidden
from models.enums import Role
from models.schemas import DeliveryOut
from repositories.base import encode_cursor
from repositories.deliveries import DeliveryRepository
from services.mappers import to_delivery
from services.notification_service import NotificationService

DELIVERY_STATUSES = {"scheduled", "in_transit", "delivered", "delayed", "cancelled"}


class DeliveryService:
    def __init__(self, deliveries: DeliveryRepository | None = None, notifications: NotificationService | None = None) -> None:
        self.deliveries = deliveries or DeliveryRepository()
        self.notifications = notifications

    def list(
        self,
        identity: Identity,
        *,
        status: str | None = None,
        limit: int = 50,
        cursor: dict[str, Any] | None = None,
    ) -> tuple[list[DeliveryOut], str | None]:
        shelter_id = None
        volunteer_id = None

        if identity.is_admin:
            pass
        elif identity.role is Role.SHELTER:
            shelter_id = identity.require_shelter()
        elif identity.role is Role.VOLUNTEER:
            volunteer_id = identity.user_id
        else:
            raise Forbidden("Donors cannot view delivery routes.")

        items, last_key = self.deliveries.list(
            limit=limit,
            cursor=cursor,
            shelter_id=shelter_id,
            volunteer_id=volunteer_id,
            status=status,
        )
        return [to_delivery(item) for item in items], encode_cursor(last_key)

    def get(self, identity: Identity, delivery_id: str) -> DeliveryOut:
        item = self.deliveries.get(delivery_id)
        self._assert_can_view(identity, item)
        return to_delivery(item)

    def confirm(self, identity: Identity, delivery_id: str) -> DeliveryOut:
        if identity.role is not Role.SHELTER:
            raise Forbidden("Only the receiving shelter can confirm a delivery.")

        item = self.deliveries.get(delivery_id)
        if item.get("shelterId") != identity.require_shelter():
            raise Forbidden("You can only confirm deliveries to your own shelter.")

        updated = self.deliveries.confirm(delivery_id, display_timestamp())

        if self.notifications is not None:
            shelter_id = str(updated.get("shelterId"))
            volunteer_id = str(updated.get("volunteerId")) if updated.get("volunteerId") else None
            self.notifications.emit(
                recipient_id=shelter_id,
                category="delivery",
                title="Receipt confirmed",
                message=f"Receipt confirmed for delivery {delivery_id}.",
                related_type="delivery",
                related_id=delivery_id,
                idempotency_key=f"delivery_receipt_confirmed:{delivery_id}",
            )
            self.notifications.emit(
                recipient_id="admin",
                category="delivery",
                title="Shelter confirmed receipt",
                message=f"Shelter confirmed receipt for delivery {delivery_id}.",
                related_type="delivery",
                related_id=delivery_id,
                idempotency_key=f"delivery_receipt_confirmed_admin:{delivery_id}",
            )
            if volunteer_id:
                self.notifications.emit(
                    recipient_id=volunteer_id,
                    category="delivery",
                    title="Delivery receipt confirmed",
                    message=f"Shelter confirmed receipt for delivery {delivery_id}.",
                    related_type="delivery",
                    related_id=delivery_id,
                    idempotency_key=f"delivery_receipt_confirmed_volunteer:{delivery_id}",
                )
            self.notifications.record_activity(
                actor=identity,
                action="receipt_confirmed",
                entity_type="delivery",
                entity_id=delivery_id,
                summary=f"Receipt confirmed for delivery {delivery_id}.",
                shelter_id=shelter_id,
                volunteer_id=volunteer_id,
                from_status=item.get("status"),
                to_status="delivered",
                idempotency_key=f"activity:delivery_receipt_confirmed:{delivery_id}",
            )
        return to_delivery(updated)

    def delay(self, identity: Identity, delivery_id: str, reason: str | None = None, scheduled_for: str | None = None) -> DeliveryOut:
        return self.delay_delivery(identity, delivery_id, reason, scheduled_for)

    def delay_delivery(self, identity: Identity, delivery_id: str, reason: str | None = None, scheduled_for: str | None = None) -> DeliveryOut:
        if identity.role not in (Role.SHELTER, Role.ADMIN, Role.VOLUNTEER):
            raise Forbidden("Not allowed.")
        item = self.deliveries.get(delivery_id)
        self._assert_can_view(identity, item)
        updated = self.deliveries.delay(delivery_id, scheduled_for or item.get("scheduledFor"), utc_now_iso(), reason)
        if self.notifications is not None:
            shelter_id = str(updated.get("shelterId"))
            volunteer_id = str(updated.get("volunteerId")) if updated.get("volunteerId") else None
            recipients = {shelter_id, "admin"}
            if volunteer_id:
                recipients.add(volunteer_id)
            for recipient in recipients:
                self.notifications.emit(
                    recipient_id=recipient,
                    category="delivery",
                    title="Delivery delayed",
                    message=f"Delivery {delivery_id} delayed. {reason or ''}".strip(),
                    related_type="delivery",
                    related_id=delivery_id,
                    idempotency_key=f"delivery_delayed:{delivery_id}:{recipient}",
                )
            self.notifications.record_activity(
                actor=identity,
                action="delivery_delayed",
                entity_type="delivery",
                entity_id=delivery_id,
                summary=f"Delivery {delivery_id} delayed.",
                shelter_id=shelter_id,
                volunteer_id=volunteer_id,
                from_status=item.get("status"),
                to_status="delayed",
                idempotency_key=f"activity:delivery_delayed:{delivery_id}",
            )
        return to_delivery(updated)

    def cancel(self, identity: Identity, delivery_id: str, reason: str | None = None) -> DeliveryOut:
        return self.cancel_delivery(identity, delivery_id, reason)

    def cancel_delivery(self, identity: Identity, delivery_id: str, reason: str | None = None) -> DeliveryOut:
        if identity.role not in (Role.SHELTER, Role.ADMIN, Role.VOLUNTEER):
            raise Forbidden("Not allowed.")
        item = self.deliveries.get(delivery_id)
        self._assert_can_view(identity, item)
        updated = self.deliveries.cancel(delivery_id, utc_now_iso())
        if self.notifications is not None:
            shelter_id = str(updated.get("shelterId"))
            volunteer_id = str(updated.get("volunteerId")) if updated.get("volunteerId") else None
            recipients = {shelter_id, "admin"}
            if volunteer_id:
                recipients.add(volunteer_id)
            for recipient in recipients:
                self.notifications.emit(
                    recipient_id=recipient,
                    category="delivery",
                    title="Delivery cancelled",
                    message=f"Delivery {delivery_id} cancelled. {reason or ''}".strip(),
                    related_type="delivery",
                    related_id=delivery_id,
                    idempotency_key=f"delivery_cancelled:{delivery_id}:{recipient}",
                    critical=True,
                )
            self.notifications.record_activity(
                actor=identity,
                action="delivery_cancelled",
                entity_type="delivery",
                entity_id=delivery_id,
                summary=f"Delivery {delivery_id} cancelled.",
                shelter_id=shelter_id,
                volunteer_id=volunteer_id,
                from_status=item.get("status"),
                to_status="cancelled",
                idempotency_key=f"activity:delivery_cancelled:{delivery_id}",
            )
        return to_delivery(updated)

    def _assert_can_view(self, identity: Identity, item: dict[str, Any]) -> None:
        if identity.is_admin:
            return
        if identity.role is Role.SHELTER and item.get("shelterId") == identity.shelter_id:
            return
        if identity.role is Role.VOLUNTEER and item.get("volunteerId") == identity.user_id:
            return
        raise Forbidden("You can only view your own deliveries.")