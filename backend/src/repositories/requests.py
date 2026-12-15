"""Shelter request persistence, including transactional approval."""

from __future__ import annotations

from typing import Any, Mapping

from botocore.exceptions import ClientError

from common.config import get_settings
from common.errors import Conflict, InventoryShortfall, NotFound, RequestNotPending
from repositories.base import BaseRepository, is_transaction_cancelled

SHELTER_INDEX = "shelterId-createdAt-index"


class RequestRepository(BaseRepository):
    def __init__(self, table: Any | None = None) -> None:
        super().__init__(get_settings().table_requests, table)
        self.inventory_table_name = get_settings().table_inventory

    def list(
        self,
        *,
        shelter_id: str | None = None,
        status: str | None = None,
        limit: int = 50,
        cursor: Mapping[str, Any] | None = None,
    ) -> tuple[list[dict[str, Any]], dict[str, Any] | None]:
        if shelter_id:
            kwargs: dict[str, Any] = {
                "IndexName": SHELTER_INDEX,
                "KeyConditionExpression": "shelterId = :shelterId",
                "Limit": limit,
                "ScanIndexForward": False,
            }
            values: dict[str, Any] = {":shelterId": shelter_id}
            if status:
                kwargs["FilterExpression"] = "#status = :status"
                kwargs["ExpressionAttributeNames"] = {"#status": "status"}
                values[":status"] = status
            kwargs["ExpressionAttributeValues"] = values
        else:
            kwargs = {"Limit": limit}
            if status:
                kwargs["FilterExpression"] = "#status = :status"
                kwargs["ExpressionAttributeNames"] = {"#status": "status"}
                kwargs["ExpressionAttributeValues"] = {":status": status}

        if cursor:
            kwargs["ExclusiveStartKey"] = dict(cursor)

        response = self.table.query(**kwargs) if shelter_id else self.table.scan(**kwargs)
        return list(response.get("Items", [])), response.get("LastEvaluatedKey")

    def get(self, request_id: str) -> dict[str, Any]:
        return self._get_or_raise({"requestId": request_id}, "Request")

    def create(self, item: dict[str, Any]) -> dict[str, Any]:
        self.table.put_item(
            Item=item,
            ConditionExpression="attribute_not_exists(requestId)",
        )
        return item

    def approve_with_reservation(
        self,
        *,
        request_id: str,
        center_id: str,
        center_name: str,
        category: str,
        quantity: int,
        updated_at: str,
    ) -> None:
        """Approve a pending request and reserve stock in one transaction.

        Both conditions are checked by DynamoDB. If either fails, nothing is
        written, so an approved request always has stock behind it.
        """

        transaction = [
            {
                "Update": {
                    "TableName": self.table_name,
                    "Key": {"requestId": request_id},
                    "UpdateExpression": (
                        "SET #status = :approved, allocatedCenterId = :centerId, "
                        "allocatedCenter = :centerName, approvedAt = :now, updatedAt = :now"
                    ),
                    "ConditionExpression": "#status = :pending AND attribute_exists(requestId)",
                    "ExpressionAttributeNames": {"#status": "status"},
                    "ExpressionAttributeValues": {
                        ":approved": "approved",
                        ":pending": "pending",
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
                    "ExpressionAttributeValues": {":quantity": quantity, ":now": updated_at},
                }
            },
        ]

        try:
            self.table.meta.client.transact_write_items(TransactItems=transaction)
        except ClientError as error:
            if not is_transaction_cancelled(error):
                raise
            reasons = error.response.get("CancellationReasons") or []
            request_reason = reasons[0].get("Code") if reasons else None
            inventory_reason = reasons[1].get("Code") if len(reasons) > 1 else None

            if inventory_reason == "ConditionalCheckFailed":
                raise InventoryShortfall() from error
            if request_reason == "ConditionalCheckFailed":
                raise RequestNotPending() from error
            raise Conflict("The allocation could not be completed.") from error

    def transition(
        self,
        request_id: str,
        *,
        from_status: str,
        to_status: str,
        updated_at: str,
    ) -> dict[str, Any]:
        try:
            response = self.table.update_item(
                Key={"requestId": request_id},
                UpdateExpression="SET #status = :to, updatedAt = :now",
                ConditionExpression="#status = :from",
                ExpressionAttributeNames={"#status": "status"},
                ExpressionAttributeValues={
                    ":to": to_status,
                    ":from": from_status,
                    ":now": updated_at,
                },
                ReturnValues="ALL_NEW",
            )
        except ClientError as error:
            from repositories.base import is_conditional_failure

            if is_conditional_failure(error):
                raise RequestNotPending(
                    "This request is not in the state this action needs."
                ) from error
            raise
        return response.get("Attributes", {})

    def fulfill_with_distribution(
        self,
        *,
        request_id: str,
        center_id: str,
        category: str,
        quantity: int,
        updated_at: str,
    ) -> None:
        """Fulfill an approved request and move reserved stock to distributed.

        Both writes are conditional and transactional so a failure cannot leave
        the request fulfilled while inventory stays inconsistent.
        """

        transaction = [
            {
                "Update": {
                    "TableName": self.table_name,
                    "Key": {"requestId": request_id},
                    "UpdateExpression": "SET #status = :fulfilled, updatedAt = :now",
                    "ConditionExpression": "#status = :approved AND attribute_exists(requestId)",
                    "ExpressionAttributeNames": {"#status": "status"},
                    "ExpressionAttributeValues": {
                        ":fulfilled": "fulfilled",
                        ":approved": "approved",
                        ":now": updated_at,
                    },
                }
            },
            {
                "Update": {
                    "TableName": self.inventory_table_name,
                    "Key": {"centerId": center_id, "category": category},
                    "UpdateExpression": (
                        "SET reserved = reserved - :quantity, "
                        "distributed = distributed + :quantity, updatedAt = :now"
                    ),
                    "ConditionExpression": "attribute_exists(centerId) AND reserved >= :quantity",
                    "ExpressionAttributeValues": {":quantity": quantity, ":now": updated_at},
                }
            },
        ]

        try:
            self.table.meta.client.transact_write_items(TransactItems=transaction)
        except ClientError as error:
            if not is_transaction_cancelled(error):
                raise
            reasons = error.response.get("CancellationReasons") or []
            request_reason = reasons[0].get("Code") if reasons else None
            inventory_reason = reasons[1].get("Code") if len(reasons) > 1 else None

            if inventory_reason == "ConditionalCheckFailed":
                raise NotFound("The matching inventory reservation was not found.") from error
            if request_reason == "ConditionalCheckFailed":
                raise RequestNotPending() from error
            raise Conflict("The receipt confirmation could not be completed.") from error

    def get_or_raise_missing(self, request_id: str) -> dict[str, Any]:
        try:
            return self.get(request_id)
        except NotFound:
            raise
