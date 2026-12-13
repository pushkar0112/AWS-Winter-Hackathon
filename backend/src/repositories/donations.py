"""Donations and collection center persistence."""

from __future__ import annotations

from typing import Any, Mapping

from botocore.exceptions import ClientError

from common.config import get_settings
from common.errors import NotFound
from repositories.base import BaseRepository, is_conditional_failure

DONOR_INDEX = "donorId-createdAt-index"


class DonationRepository(BaseRepository):
    def __init__(self, table: Any | None = None) -> None:
        super().__init__(get_settings().table_donations, table)

    def list(
        self,
        *,
        donor_id: str | None = None,
        status: str | None = None,
        limit: int = 50,
        cursor: Mapping[str, Any] | None = None,
    ) -> tuple[list[dict[str, Any]], dict[str, Any] | None]:
        names: dict[str, str] = {}
        values: dict[str, Any] = {}

        if donor_id:
            kwargs: dict[str, Any] = {
                "IndexName": DONOR_INDEX,
                "KeyConditionExpression": "donorId = :donorId",
                "Limit": limit,
                "ScanIndexForward": False,
            }
            values[":donorId"] = donor_id
            if status:
                kwargs["FilterExpression"] = "#status = :status"
                names["#status"] = "status"
                values[":status"] = status
        else:
            kwargs = {"Limit": limit}
            if status:
                kwargs["FilterExpression"] = "#status = :status"
                names["#status"] = "status"
                values[":status"] = status

        if names:
            kwargs["ExpressionAttributeNames"] = names
        if values:
            kwargs["ExpressionAttributeValues"] = values
        if cursor:
            kwargs["ExclusiveStartKey"] = dict(cursor)

        response = self.table.query(**kwargs) if donor_id else self.table.scan(**kwargs)
        return list(response.get("Items", [])), response.get("LastEvaluatedKey")

    def get(self, donation_id: str) -> dict[str, Any]:
        return self._get_or_raise({"donationId": donation_id}, "Donation")

    def create(self, item: dict[str, Any]) -> dict[str, Any]:
        self.table.put_item(
            Item=item,
            ConditionExpression="attribute_not_exists(donationId)",
        )
        return item

    def update_status(
        self, donation_id: str, status: str, updated_at: str
    ) -> dict[str, Any]:
        try:
            response = self.table.update_item(
                Key={"donationId": donation_id},
                UpdateExpression="SET #status = :status, updatedAt = :updatedAt",
                ConditionExpression="attribute_exists(donationId)",
                ExpressionAttributeNames={"#status": "status"},
                ExpressionAttributeValues={":status": status, ":updatedAt": updated_at},
                ReturnValues="ALL_NEW",
            )
        except ClientError as error:
            if is_conditional_failure(error):
                raise NotFound("Donation not found.") from error
            raise
        return response.get("Attributes", {})


    def update_photos(
        self,
        donation_id: str,
        donor_id: str,
        keys: list[str],
        photo_count: int,
        updated_at: str,
    ) -> dict[str, Any]:
        """Attach image keys to a donation the caller owns.

        The condition checks ownership again, so a key can never be attached to
        another donor's donation, even after a slow read.
        """

        try:
            response = self.table.update_item(
                Key={"donationId": donation_id},
                UpdateExpression=(
                    "SET photoKeys = :keys, photoCount = :count, updatedAt = :now"
                ),
                ConditionExpression=(
                    "attribute_exists(donationId) AND donorId = :donor"
                ),
                ExpressionAttributeValues={
                    ":keys": keys,
                    ":count": photo_count,
                    ":donor": donor_id,
                    ":now": updated_at,
                },
                ReturnValues="ALL_NEW",
            )
        except ClientError as error:
            if is_conditional_failure(error):
                raise NotFound("Donation not found.") from error
            raise
        return response.get("Attributes", {})


class CollectionCenterRepository(BaseRepository):
    def __init__(self, table: Any | None = None) -> None:
        super().__init__(get_settings().table_collection_centers, table)

    def list(self) -> list[dict[str, Any]]:
        response = self.table.scan()
        items = list(response.get("Items", []))
        items.sort(key=lambda item: float(item.get("distanceKm", 0)))
        return items

    def get(self, center_id: str) -> dict[str, Any]:
        return self._get_or_raise({"centerId": center_id}, "Collection center")
