"""Notification and activity persistence."""

from __future__ import annotations

from typing import Any, Mapping

from botocore.exceptions import ClientError

from common.config import get_settings
from common.errors import Conflict, NotFound
from repositories.base import BaseRepository, is_conditional_failure


class NotificationRepository(BaseRepository):
    def __init__(self, table: Any | None = None) -> None:
        super().__init__(get_settings().table_notifications, table)

    def list_for_recipient(
        self,
        recipient_id: str,
        *,
        unread_only: bool = False,
        limit: int = 50,
        cursor: Mapping[str, Any] | None = None,
    ) -> tuple[list[dict[str, Any]], dict[str, Any] | None]:
        kwargs: dict[str, Any] = {"Limit": limit}
        values: dict[str, Any] = {":recipientId": recipient_id}
        names: dict[str, str] = {}
        filter_expr = "#recipientId = :recipientId"
        names["#recipientId"] = "recipientId"
        if unread_only:
            filter_expr += " AND #read = :read"
            names["#read"] = "read"
            values[":read"] = False
        kwargs["FilterExpression"] = filter_expr
        kwargs["ExpressionAttributeNames"] = names
        kwargs["ExpressionAttributeValues"] = values
        if cursor:
            kwargs["ExclusiveStartKey"] = dict(cursor)
        response = self.table.scan(**kwargs)
        items = list(response.get("Items", []))
        items.sort(key=lambda item: str(item.get("createdAt", "")), reverse=True)
        return items[:limit], response.get("LastEvaluatedKey")

    def get(self, notification_id: str) -> dict[str, Any]:
        return self._get_or_raise({"notificationId": notification_id}, "Notification")

    def create(self, item: dict[str, Any]) -> dict[str, Any]:
        try:
            self.table.put_item(
                Item=item,
                ConditionExpression="attribute_not_exists(idempotencyKey)",
            )
        except ClientError as error:
            if is_conditional_failure(error):
                raise Conflict("Duplicate notification.") from error
            raise
        return item

    def create_if_absent(self, item: dict[str, Any]) -> bool:
        try:
            self.create(item)
            return True
        except Conflict:
            return False

    def mark_read(self, notification_id: str, recipient_id: str, read_at: str) -> dict[str, Any]:
        try:
            response = self.table.update_item(
                Key={"notificationId": notification_id},
                UpdateExpression="SET #read = :read, readAt = :readAt",
                ConditionExpression="attribute_exists(notificationId) AND recipientId = :recipient",
                ExpressionAttributeNames={"#read": "read"},
                ExpressionAttributeValues={
                    ":read": True,
                    ":readAt": read_at,
                    ":recipient": recipient_id,
                },
                ReturnValues="ALL_NEW",
            )
        except ClientError as error:
            if is_conditional_failure(error):
                raise NotFound("Notification not found.") from error
            raise
        return response.get("Attributes", {})

    def mark_all_read(self, recipient_id: str, read_at: str) -> int:
        items, _ = self.list_for_recipient(recipient_id, limit=500)
        count = 0
        for item in items:
            if item.get("read"):
                continue
            try:
                self.table.update_item(
                    Key={"notificationId": item["notificationId"]},
                    UpdateExpression="SET #read = :read, readAt = :readAt",
                    ConditionExpression="recipientId = :recipient",
                    ExpressionAttributeNames={"#read": "read"},
                    ExpressionAttributeValues={
                        ":read": True,
                        ":readAt": read_at,
                        ":recipient": recipient_id,
                    },
                )
                count += 1
            except ClientError:
                continue
        return count

    def count_unread(self, recipient_id: str) -> int:
        items, _ = self.list_for_recipient(recipient_id, unread_only=True, limit=500)
        return len(items)


class ActivityRepository(BaseRepository):
    def __init__(self, table: Any | None = None) -> None:
        super().__init__(get_settings().table_activity, table)

    def create(self, item: dict[str, Any]) -> dict[str, Any]:
        try:
            self.table.put_item(
                Item=item,
                ConditionExpression="attribute_not_exists(idempotencyKey)",
            )
        except ClientError as error:
            if is_conditional_failure(error):
                raise Conflict("Duplicate activity.") from error
            raise
        return item

    def _matches(self, item: dict[str, Any], *, role: str, user_id: str, shelter_id: str | None) -> bool:
        if role == "admin":
            return True
        if role == "donor":
            return item.get("donorId") == user_id or item.get("actorId") == user_id
        if role == "shelter":
            return item.get("shelterId") == shelter_id or item.get("actorId") == user_id
        if role == "volunteer":
            return item.get("volunteerId") == user_id or item.get("actorId") == user_id
        return False

    def list_for_user(
        self,
        *,
        role: str,
        user_id: str,
        shelter_id: str | None = None,
        limit: int = 50,
        cursor: Mapping[str, Any] | None = None,
    ) -> tuple[list[dict[str, Any]], dict[str, Any] | None]:
        collected: list[dict[str, Any]] = []
        start_key = dict(cursor) if cursor else None
        last_evaluated: dict[str, Any] | None = None
        while len(collected) < limit:
            kwargs: dict[str, Any] = {"Limit": max(limit, 50)}
            if start_key:
                kwargs["ExclusiveStartKey"] = start_key
            response = self.table.scan(**kwargs)
            for item in response.get("Items", []):
                if self._matches(item, role=role, user_id=user_id, shelter_id=shelter_id):
                    collected.append(item)
            last_evaluated = response.get("LastEvaluatedKey")
            if not last_evaluated:
                break
            start_key = dict(last_evaluated)
            if len(collected) >= limit:
                break
        collected.sort(key=lambda item: str(item.get("createdAt", "")), reverse=True)
        page = collected[:limit]
        next_cursor = last_evaluated if len(collected) >= limit and last_evaluated else None
        return page, next_cursor


class NotificationPreferenceRepository(BaseRepository):
    def __init__(self, table: Any | None = None) -> None:
        super().__init__(get_settings().table_notification_preferences, table)

    def get(self, user_id: str) -> dict[str, Any] | None:
        try:
            return self._get_or_raise({"userId": user_id}, "NotificationPreference")
        except NotFound:
            return None

    def save(self, user_id: str, categories: list[str], updated_at: str) -> dict[str, Any]:
        item = {
            "userId": user_id,
            "categories": categories,
            "updatedAt": updated_at,
        }
        self.table.put_item(Item=item)
        return item