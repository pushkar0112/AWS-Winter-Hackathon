"""Inventory read models and stock summaries."""

from __future__ import annotations

from common.auth import Identity
from common.errors import Forbidden
from models.schemas import InventoryRowOut, InventorySummaryOut
from repositories.inventory import InventoryRepository
from services.mappers import to_inventory_row

LOW_STOCK_THRESHOLD = 40


class InventoryService:
    def __init__(self, inventory: InventoryRepository | None = None) -> None:
        self.inventory = inventory or InventoryRepository()

    def _require_admin(self, identity: Identity) -> None:
        if not identity.is_admin:
            raise Forbidden("Only administrators can view full inventory.")

    def list_rows(self, identity: Identity) -> list[InventoryRowOut]:
        self._require_admin(identity)
        return [to_inventory_row(item) for item in self.inventory.list_all()]

    def summary(self, identity: Identity) -> InventorySummaryOut:
        self._require_admin(identity)
        rows = [to_inventory_row(item) for item in self.inventory.list_all()]

        by_category: dict[str, dict[str, int]] = {}
        totals = {"available": 0, "reserved": 0, "distributed": 0}

        for row in rows:
            bucket = by_category.setdefault(
                row.category.value,
                {"available": 0, "reserved": 0, "distributed": 0},
            )
            bucket["available"] += row.available
            bucket["reserved"] += row.reserved
            bucket["distributed"] += row.distributed
            totals["available"] += row.available
            totals["reserved"] += row.reserved
            totals["distributed"] += row.distributed

        return InventorySummaryOut(
            available=totals["available"],
            reserved=totals["reserved"],
            distributed=totals["distributed"],
            by_category=by_category,
            low_stock_rows=[row for row in rows if row.available < LOW_STOCK_THRESHOLD],
        )
