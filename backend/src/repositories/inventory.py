"""Inventory persistence with conditional stock moves.

Every stock change uses a condition, so a stale read can never oversell.
"""

from __future__ import annotations

from typing import Any

from botocore.exceptions import ClientError

from common.config import get_settings
from common.errors import InventoryShortfall, NotFound
from repositories.base import BaseRepository, is_conditional_failure


class InventoryRepository(BaseRepository):
    def __init__(self, table: Any | None = None) -> None:
        super().__init__(get_settings().table_inventory, table)

    def list_all(self, limit: int = 200) -> list[dict[str, Any]]:
        response = self.table.scan(Limit=limit)
        items = list(response.get("Items", []))
        items.sort(key=lambda item: (str(item.get("center", "")), str(item.get("category", ""))))
        return items

    def get(self, center_id: str, category: str) -> dict[str, Any]:
        return self._get_or_raise({"centerId": center_id, "category": category}, "Inventory row")

    def reserve(self, center_id: str, category: str, quantity: int, updated_at: str) -> dict[str, Any]:
        """Move stock from available to reserved only if enough exists.

        The condition is evaluated by DynamoDB in the same write, so two
        concurrent approvals cannot both succeed on the same units.
        """

        try:
            response = self.table.update_item(
                Key={"centerId": center_id, "category": category},
                UpdateExpression=(
                    "SET available = available - :quantity, "
                    "reserved = reserved + :quantity, updatedAt = :updatedAt"
                ),
                ConditionExpression="attribute_exists(centerId) AND available >= :quantity",
                ExpressionAttributeValues={":quantity": quantity, ":updatedAt": updated_at},
                ReturnValues="ALL_NEW",
            )
        except ClientError as error:
            if is_conditional_failure(error):
                raise InventoryShortfall() from error
            raise
        return response.get("Attributes", {})

    def release_reservation(self, center_id: str, category: str, quantity: int, updated_at: str) -> dict[str, Any]:
        """Move reserved units back to available."""

        try:
            response = self.table.update_item(
                Key={"centerId": center_id, "category": category},
                UpdateExpression=(
                    "SET reserved = reserved - :quantity, "
                    "available = available + :quantity, updatedAt = :updatedAt"
                ),
                ConditionExpression="attribute_exists(centerId) AND reserved >= :quantity",
                ExpressionAttributeValues={":quantity": quantity, ":updatedAt": updated_at},
                ReturnValues="ALL_NEW",
            )
        except ClientError as error:
            if is_conditional_failure(error):
                raise NotFound("The matching inventory reservation was not found.") from error
            raise
        return response.get("Attributes", {})

    def add_available(self, center_id: str, category: str, quantity: int, updated_at: str) -> dict[str, Any]:
        """Increase available stock (donation verified). Create row if needed."""

        try:
            response = self.table.update_item(
                Key={"centerId": center_id, "category": category},
                UpdateExpression=(
                    "SET available = if_not_exists(available, :zero) + :quantity, "
                    "reserved = if_not_exists(reserved, :zero), "
                    "distributed = if_not_exists(distributed, :zero), "
                    "updatedAt = :updatedAt, #center = if_not_exists(#center, :center)"
                ),
                ConditionExpression="attribute_exists(centerId) OR attribute_not_exists(centerId)",
                ExpressionAttributeNames={"#center": "center"},
                ExpressionAttributeValues={
                    ":quantity": quantity,
                    ":zero": 0,
                    ":updatedAt": updated_at,
                    ":center": center_id,
                },
                ReturnValues="ALL_NEW",
            )
        except ClientError as error:
            raise
        return response.get("Attributes", {})

    def mark_distributed(self, center_id: str, category: str, quantity: int, updated_at: str) -> dict[str, Any]:
        """Move reserved units to distributed after a confirmed handover."""

        try:
            response = self.table.update_item(
                Key={"centerId": center_id, "category": category},
                UpdateExpression=(
                    "SET reserved = reserved - :quantity, "
                    "distributed = distributed + :quantity, updatedAt = :updatedAt"
                ),
                ConditionExpression="attribute_exists(centerId) AND reserved >= :quantity",
                ExpressionAttributeValues={":quantity": quantity, ":updatedAt": updated_at},
                ReturnValues="ALL_NEW",
            )
        except ClientError as error:
            if is_conditional_failure(error):
                raise NotFound("The matching inventory reservation was not found.") from error
            raise
        return response.get("Attributes", {})

    def fulfill_with_distribution(self, center_id: str, category: str, quantity: int, updated_at: str) -> dict[str, Any]:
        return self.mark_distributed(center_id, category, quantity, updated_at)