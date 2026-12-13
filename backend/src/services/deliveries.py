"""Delivery read and confirm rules, scoped to the caller."""

from __future__ import annotations

from typing import Any

from common.auth import Identity
from common.clock import display_timestamp
from common.errors import Forbidden
from models.enums import Role
from models.schemas import DeliveryOut
from repositories.base import encode_cursor
from repositories.deliveries import DeliveryRepository
from services.mappers import to_delivery


class DeliveryService:
    def __init__(self, deliveries: DeliveryRepository | None = None) -> None:
        self.deliveries = deliveries or DeliveryRepository()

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
        return to_delivery(updated)

    def _assert_can_view(self, identity: Identity, item: dict[str, Any]) -> None:
        if identity.is_admin:
            return
        if identity.role is Role.SHELTER and item.get("shelterId") == identity.shelter_id:
            return
        if identity.role is Role.VOLUNTEER and item.get("volunteerId") == identity.user_id:
            return
        raise Forbidden("You can only view your own deliveries.")
