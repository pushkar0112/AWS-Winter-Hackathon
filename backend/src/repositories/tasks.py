"""Volunteer delivery task persistence.

The claim write is conditional. Two volunteers cannot both claim a task, even
if their reads happen at the same time.
"""

from __future__ import annotations

from typing import Any, Mapping

from botocore.exceptions import ClientError

from common.config import get_settings
from common.errors import Conflict, NotFound, TaskAlreadyClaimed
from repositories.base import BaseRepository, is_conditional_failure


class TaskRepository(BaseRepository):
    def __init__(self, table: Any | None = None) -> None:
        super().__init__(get_settings().table_tasks, table)

    def list(
        self,
        *,
        limit: int = 50,
        cursor: Mapping[str, Any] | None = None,
        status: str | None = None,
    ) -> tuple[list[dict[str, Any]], dict[str, Any] | None]:
        kwargs: dict[str, Any] = {"Limit": limit}
        if status:
            kwargs["FilterExpression"] = "#status = :status"
            kwargs["ExpressionAttributeNames"] = {"#status": "status"}
            kwargs["ExpressionAttributeValues"] = {":status": status}
        if cursor:
            kwargs["ExclusiveStartKey"] = dict(cursor)
        response = self.table.scan(**kwargs)
        return list(response.get("Items", [])), response.get("LastEvaluatedKey")

    def list_for_volunteer(
        self, volunteer_id: str, *, limit: int = 50
    ) -> list[dict[str, Any]]:
        response = self.table.scan(
            Limit=limit,
            FilterExpression="#status = :available OR claimedBy = :volunteer",
            ExpressionAttributeNames={"#status": "status"},
            ExpressionAttributeValues={
                ":available": "available",
                ":volunteer": volunteer_id,
            },
        )
        return list(response.get("Items", []))

    def get(self, task_id: str) -> dict[str, Any]:
        return self._get_or_raise({"taskId": task_id}, "Task")

    def claim(self, task_id: str, volunteer_id: str, updated_at: str) -> dict[str, Any]:
        try:
            response = self.table.update_item(
                Key={"taskId": task_id},
                UpdateExpression=(
                    "SET #status = :claimed, claimedBy = :volunteer, "
                    "claimedAt = :now, updatedAt = :now"
                ),
                ConditionExpression=(
                    "attribute_exists(taskId) AND #status = :available "
                    "AND attribute_not_exists(claimedBy)"
                ),
                ExpressionAttributeNames={"#status": "status"},
                ExpressionAttributeValues={
                    ":claimed": "claimed",
                    ":available": "available",
                    ":volunteer": volunteer_id,
                    ":now": updated_at,
                },
                ReturnValues="ALL_NEW",
            )
        except ClientError as error:
            if is_conditional_failure(error):
                raise TaskAlreadyClaimed() from error
            raise
        return response.get("Attributes", {})

    def transition(
        self,
        task_id: str,
        *,
        volunteer_id: str,
        from_status: str,
        to_status: str,
        updated_at: str,
    ) -> dict[str, Any]:
        try:
            response = self.table.update_item(
                Key={"taskId": task_id},
                UpdateExpression="SET #status = :to, updatedAt = :now",
                ConditionExpression="attribute_exists(taskId) AND claimedBy = :volunteer AND #status = :from",
                ExpressionAttributeNames={"#status": "status"},
                ExpressionAttributeValues={
                    ":to": to_status,
                    ":from": from_status,
                    ":volunteer": volunteer_id,
                    ":now": updated_at,
                },
                ReturnValues="ALL_NEW",
            )
        except ClientError as error:
            if is_conditional_failure(error):
                raise Conflict(
                    "This task is not assigned to you in the state this action needs."
                ) from error
            raise
        return response.get("Attributes", {})

    def cancel(self, task_id: str, volunteer_id: str | None, updated_at: str) -> dict[str, Any]:
        try:
            if volunteer_id:
                response = self.table.update_item(
                    Key={"taskId": task_id},
                    UpdateExpression="SET #status = :cancelled, updatedAt = :now",
                    ConditionExpression="attribute_exists(taskId) AND claimedBy = :volunteer AND #status IN (:claimed, :picked_up)",
                    ExpressionAttributeNames={"#status": "status"},
                    ExpressionAttributeValues={
                        ":cancelled": "cancelled",
                        ":claimed": "claimed",
                        ":picked_up": "picked_up",
                        ":volunteer": volunteer_id,
                        ":now": updated_at,
                    },
                    ReturnValues="ALL_NEW",
                )
            else:
                response = self.table.update_item(
                    Key={"taskId": task_id},
                    UpdateExpression="SET #status = :cancelled, updatedAt = :now",
                    ConditionExpression="attribute_exists(taskId) AND #status = :available",
                    ExpressionAttributeNames={"#status": "status"},
                    ExpressionAttributeValues={
                        ":cancelled": "cancelled",
                        ":available": "available",
                        ":now": updated_at,
                    },
                    ReturnValues="ALL_NEW",
                )
        except ClientError as error:
            if is_conditional_failure(error):
                raise Conflict("This task cannot be cancelled in its current state.") from error
            raise
        return response.get("Attributes", {})

    def get_or_none(self, task_id: str) -> dict[str, Any] | None:
        response = self.table.get_item(Key={"taskId": task_id})
        item = response.get("Item")
        return item if item else None

    def require(self, task_id: str) -> dict[str, Any]:
        item = self.get_or_none(task_id)
        if not item:
            raise NotFound("Task not found.")
        return item
