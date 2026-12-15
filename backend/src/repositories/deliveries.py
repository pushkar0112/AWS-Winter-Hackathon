"""Delivery persistence and volunteer roster persistence."""

from __future__ import annotations

from typing import Any, Mapping

from botocore.exceptions import ClientError

from common.config import get_settings
from common.errors import Conflict, NotFound
from repositories.base import BaseRepository, is_conditional_failure


class DeliveryRepository(BaseRepository):
    def __init__(self, table: Any | None = None) -> None:
        super().__init__(get_settings().table_deliveries, table)

    def list(
        self,
        *,
        limit: int = 50,
        cursor: Mapping[str, Any] | None = None,
        shelter_id: str | None = None,
        volunteer_id: str | None = None,
        status: str | None = None,
    ) -> tuple[list[dict[str, Any]], dict[str, Any] | None]:
        if shelter_id:
            kwargs: dict[str, Any] = {
                "IndexName": "shelterId-index",
                "KeyConditionExpression": "shelterId = :shelterId",
                "Limit": limit,
            }
            values: dict[str, Any] = {":shelterId": shelter_id}
        elif volunteer_id:
            kwargs = {
                "IndexName": "volunteerId-index",
                "KeyConditionExpression": "volunteerId = :volunteerId",
                "Limit": limit,
            }
            values = {":volunteerId": volunteer_id}
        else:
            kwargs = {"Limit": limit}
            values = {}

        if status:
            kwargs["FilterExpression"] = "#status = :status"
            kwargs["ExpressionAttributeNames"] = {"#status": "status"}
            values[":status"] = status
        if values:
            kwargs["ExpressionAttributeValues"] = values
        if cursor:
            kwargs["ExclusiveStartKey"] = dict(cursor)

        response = (
            self.table.query(**kwargs)
            if shelter_id or volunteer_id
            else self.table.scan(**kwargs)
        )
        return list(response.get("Items", [])), response.get("LastEvaluatedKey")

    def get(self, delivery_id: str) -> dict[str, Any]:
        return self._get_or_raise({"deliveryId": delivery_id}, "Delivery")

    def create(self, item: dict[str, Any]) -> dict[str, Any]:
        self.table.put_item(
            Item=item,
            ConditionExpression="attribute_not_exists(deliveryId)",
        )
        return item

    def delay(self, delivery_id: str, scheduled_for: str, updated_at: str, reason: str | None = None) -> dict[str, Any]:
        try:
            response = self.table.update_item(
                Key={"deliveryId": delivery_id},
                UpdateExpression="SET #status = :delayed, scheduledFor = :scheduledFor, delayReason = :reason, updatedAt = :updatedAt",
                ConditionExpression="attribute_exists(deliveryId)",
                ExpressionAttributeNames={"#status": "status"},
                ExpressionAttributeValues={
                    ":delayed": "delayed",
                    ":scheduledFor": scheduled_for,
                    ":reason": reason or "",
                    ":updatedAt": updated_at,
                },
                ReturnValues="ALL_NEW",
            )
        except ClientError as error:
            if is_conditional_failure(error):
                raise Conflict("Delivery not found.") from error
            raise
        return response.get("Attributes", {})

    def cancel(self, delivery_id: str, updated_at: str) -> dict[str, Any]:
        try:
            response = self.table.update_item(
                Key={"deliveryId": delivery_id},
                UpdateExpression="SET #status = :cancelled, updatedAt = :updatedAt",
                ConditionExpression="attribute_exists(deliveryId) AND #status <> :delivered",
                ExpressionAttributeNames={"#status": "status"},
                ExpressionAttributeValues={
                    ":cancelled": "cancelled",
                    ":delivered": "delivered",
                    ":updatedAt": updated_at,
                },
                ReturnValues="ALL_NEW",
            )
        except ClientError as error:
            if is_conditional_failure(error):
                raise Conflict("This delivery cannot be cancelled.") from error
            raise
        return response.get("Attributes", {})

    def confirm(self, delivery_id: str, completed_at: str) -> dict[str, Any]:
        item = self.get(delivery_id)
        if item.get("status") == "delivered":
            return item
        try:
            response = self.table.update_item(
                Key={"deliveryId": delivery_id},
                UpdateExpression="SET #status = :delivered, completedAt = :completedAt",
                ConditionExpression=(
                    "attribute_exists(deliveryId) AND #status IN (:scheduled, :inTransit)"
                ),
                ExpressionAttributeNames={"#status": "status"},
                ExpressionAttributeValues={
                    ":delivered": "delivered",
                    ":scheduled": "scheduled",
                    ":inTransit": "in_transit",
                    ":completedAt": completed_at,
                },
                ReturnValues="ALL_NEW",
            )
        except ClientError as error:
            if is_conditional_failure(error):
                raise Conflict("This delivery is already closed or not ready to confirm.") from error
            raise
        return response.get("Attributes", {})


class VolunteerRepository(BaseRepository):
    def __init__(self, table: Any | None = None) -> None:
        super().__init__(get_settings().table_volunteers, table)

    def list(self, limit: int = 100) -> list[dict[str, Any]]:
        response = self.table.scan(Limit=limit)
        items = list(response.get("Items", []))
        items.sort(key=lambda item: str(item.get("name", "")))
        return items

    def get(self, volunteer_id: str) -> dict[str, Any]:
        return self._get_or_raise({"volunteerId": volunteer_id}, "Volunteer")

    def require_exists(self, volunteer_id: str) -> None:
        try:
            self.get(volunteer_id)
        except NotFound:
            raise
