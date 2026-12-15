"""Allocation recommendation persistence.

Recommendations are generated without changing inventory. Only an approved
recommendation reserves stock, and the approval is transactional.
"""

from __future__ import annotations

from typing import Any, Mapping

from botocore.exceptions import ClientError

from common.config import get_settings
from common.errors import Conflict, InventoryShortfall, NotFound, RecommendationNotPending, RequestNotPending
from repositories.base import BaseRepository, is_transaction_cancelled

SHELTER_INDEX = "shelterId-createdAt-index"  # not used, kept for future queries


class RecommendationRepository(BaseRepository):
    def __init__(self, table: Any | None = None) -> None:
        super().__init__(get_settings().table_allocations, table)
        self.inventory_table_name = get_settings().table_inventory
        self.requests_table_name = get_settings().table_requests

    def list(
        self,
        *,
        status: str | None = None,
        shelter_id: str | None = None,
        limit: int = 100,
        cursor: Mapping[str, Any] | None = None,
    ) -> tuple[list[dict[str, Any]], dict[str, Any] | None]:
        kwargs: dict[str, Any] = {"Limit": limit}
        values: dict[str, Any] = {}
        names: dict[str, str] = {}

        if status:
            kwargs["FilterExpression"] = "#status = :status"
            names["#status"] = "status"
            values[":status"] = status
        if shelter_id:
            extra = "#shelterId = :shelterId"
            if "FilterExpression" in kwargs:
                kwargs["FilterExpression"] = f"({kwargs['FilterExpression']}) AND {extra}"
            else:
                kwargs["FilterExpression"] = extra
            names["#shelterId"] = "shelterId"
            values[":shelterId"] = shelter_id

        if names:
            kwargs["ExpressionAttributeNames"] = names
        if values:
            kwargs["ExpressionAttributeValues"] = values
        if cursor:
            kwargs["ExclusiveStartKey"] = dict(cursor)

        response = self.table.scan(**kwargs)
        items = list(response.get("Items", []))
        items.sort(key=lambda item: float(item.get("priorityScore", 0)), reverse=True)
        return items[:limit], response.get("LastEvaluatedKey")

    def get(self, recommendation_id: str) -> dict[str, Any]:
        return self._get_or_raise({"recommendationId": recommendation_id}, "Recommendation")

    def create(self, item: dict[str, Any]) -> dict[str, Any]:
        from decimal import Decimal

        def convert(value: Any) -> Any:
            if isinstance(value, float):
                return Decimal(str(value))
            if isinstance(value, dict):
                return {key: convert(val) for key, val in value.items()}
            if isinstance(value, list):
                return [convert(val) for val in value]
            return value

        stored = convert(item)
        self.table.put_item(
            Item=stored,
            ConditionExpression="attribute_not_exists(recommendationId)",
        )
        return item

    def pending_for_request(self, request_id: str) -> list[dict[str, Any]]:
        items, _ = self.list(status="pending", limit=500)
        return [item for item in items if item.get("requestId") == request_id]

    def approve_with_reservation(
        self,
        *,
        recommendation_id: str,
        request_id: str,
        center_id: str,
        center_name: str,
        category: str,
        quantity: int,
        updated_at: str,
    ) -> None:
        transaction = [
            {
                "Update": {
                    "TableName": self.table_name,
                    "Key": {"recommendationId": recommendation_id},
                    "UpdateExpression": (
                        "SET #status = :approved, approvedQuantity = :quantity, "
                        "approvedCenterId = :centerId, approvedCenter = :centerName, "
                        "approvedAt = :now, updatedAt = :now"
                    ),
                    "ConditionExpression": "#status = :pending AND attribute_exists(recommendationId)",
                    "ExpressionAttributeNames": {"#status": "status"},
                    "ExpressionAttributeValues": {
                        ":approved": "approved",
                        ":pending": "pending",
                        ":quantity": quantity,
                        ":centerId": center_id,
                        ":centerName": center_name,
                        ":now": updated_at,
                    },
                }
            },
            {
                "Update": {
                    "TableName": self.inventory_table_name,
                    "Key": {"centerId": center_id, "category": category},
                    "UpdateExpression": (
                        "SET available = available - :quantity, "
                        "reserved = reserved + :quantity, updatedAt = :now"
                    ),
                    "ConditionExpression": "attribute_exists(centerId) AND available >= :quantity",
                    "ExpressionAttributeValues": {
                        ":quantity": quantity,
                        ":now": updated_at,
                    },
                }
            },
            {
                "Update": {
                    "TableName": self.requests_table_name,
                    "Key": {"requestId": request_id},
                    "UpdateExpression": (
                        "SET #status = :approved, "
                        "allocatedQuantity = if_not_exists(allocatedQuantity, :zero) + :quantity, "
                        "allocatedCenterId = :centerId, allocatedCenter = :centerName, "
                        "approvedAt = :now, updatedAt = :now"
                    ),
                    "ConditionExpression": (
                        "attribute_exists(requestId) AND #status = :pending"
                    ),
                    "ExpressionAttributeNames": {"#status": "status"},
                    "ExpressionAttributeValues": {
                        ":approved": "approved",
                        ":pending": "pending",
                        ":quantity": quantity,
                        ":zero": 0,
                        ":centerId": center_id,
                        ":centerName": center_name,
                        ":now": updated_at,
                    },
                }
            },
        ]

        try:
            self.table.meta.client.transact_write_items(TransactItems=transaction)
        except ClientError as error:
            if not is_transaction_cancelled(error):
                raise
            reasons = error.response.get("CancellationReasons") or []
            recommendation_reason = reasons[0].get("Code") if reasons else None
            inventory_reason = reasons[1].get("Code") if len(reasons) > 1 else None
            request_reason = reasons[2].get("Code") if len(reasons) > 2 else None

            if inventory_reason == "ConditionalCheckFailed":
                raise InventoryShortfall() from error
            if recommendation_reason == "ConditionalCheckFailed":
                raise RecommendationNotPending() from error
            if request_reason == "ConditionalCheckFailed":
                raise RequestNotPending() from error
            raise Conflict("The allocation could not be completed.") from error

    def reject(self, recommendation_id: str, reason: str, updated_at: str) -> dict[str, Any]:
        try:
            response = self.table.update_item(
                Key={"recommendationId": recommendation_id},
                UpdateExpression=(
                    "SET #status = :rejected, rejectionReason = :reason, "
                    "rejectedAt = :now, updatedAt = :now"
                ),
                ConditionExpression="#status = :pending AND attribute_exists(recommendationId)",
                ExpressionAttributeNames={"#status": "status"},
                ExpressionAttributeValues={
                    ":rejected": "rejected",
                    ":pending": "pending",
                    ":reason": reason,
                    ":now": updated_at,
                },
                ReturnValues="ALL_NEW",
            )
        except ClientError as error:
            from repositories.base import is_conditional_failure

            if is_conditional_failure(error):
                raise RecommendationNotPending() from error
            raise
        return response.get("Attributes", {})
