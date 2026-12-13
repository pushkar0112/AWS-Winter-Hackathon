"""Shelter persistence."""

from __future__ import annotations

from typing import Any

from common.config import get_settings
from repositories.base import BaseRepository


class ShelterRepository(BaseRepository):
    def __init__(self, table: Any | None = None) -> None:
        super().__init__(get_settings().table_shelters, table)

    def list(self, limit: int = 100) -> list[dict[str, Any]]:
        response = self.table.scan(Limit=limit)
        items = list(response.get("Items", []))
        items.sort(key=lambda item: str(item.get("name", "")))
        return items

    def get(self, shelter_id: str) -> dict[str, Any]:
        return self._get_or_raise({"shelterId": shelter_id}, "Shelter")

    def adjust_open_requests(self, shelter_id: str, delta: int) -> None:
        if delta == 0:
            return
        condition = "attribute_exists(shelterId)"
        if delta < 0:
            condition += " AND openRequests > :zero"
        try:
            self.table.update_item(
                Key={"shelterId": shelter_id},
                UpdateExpression="ADD openRequests :delta",
                ConditionExpression=condition,
                ExpressionAttributeValues=(
                    {":delta": delta, ":zero": 0} if delta < 0 else {":delta": delta}
                ),
            )
        except Exception as error:  # noqa: BLE001 - counters must not break the request
            # A counter cannot block the business action, so log and continue.
            from common.logging import get_logger

            get_logger("blanketrun.shelters").warning(
                "shelter_counter_update_failed",
                extra={"shelter_id": shelter_id, "delta": delta, "error": type(error).__name__},
            )
