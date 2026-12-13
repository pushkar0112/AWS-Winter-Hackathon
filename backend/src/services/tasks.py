"""Volunteer task claiming and route status transitions."""

from __future__ import annotations

from common.auth import Identity
from common.clock import display_timestamp, today_iso, utc_now_iso
from common.errors import AppError, Conflict, Forbidden
from common.ids import new_id
from common.logging import get_logger
from models.enums import Role
from models.schemas import TaskOut
from repositories.deliveries import DeliveryRepository
from repositories.tasks import TaskRepository
from services.mappers import to_task

logger = get_logger("blanketrun.tasks")

_CATEGORY_PLURAL = {"blanket": "blankets", "jacket": "jackets", "sweater": "sweaters"}


class TaskService:
    def __init__(
        self,
        tasks: TaskRepository | None = None,
        deliveries: DeliveryRepository | None = None,
    ) -> None:
        self.tasks = tasks or TaskRepository()
        self.deliveries = deliveries or DeliveryRepository()

    def list(self, identity: Identity) -> list[TaskOut]:
        if identity.is_admin:
            items, _ = self.tasks.list(limit=100)
        elif identity.role is Role.VOLUNTEER:
            items = self.tasks.list_for_volunteer(identity.user_id, limit=100)
        else:
            raise Forbidden("Only volunteers and administrators can view tasks.")
        return [to_task(item) for item in items]

    def claim(self, identity: Identity, task_id: str) -> TaskOut:
        if identity.role is not Role.VOLUNTEER:
            raise Forbidden("Only volunteers can claim tasks.")

        task = self.tasks.require(task_id)

        if task.get("claimedBy") == identity.user_id and task.get("status") == "claimed":
            return to_task(task)

        if task.get("status") != "available" or task.get("claimedBy"):
            raise Conflict("Another volunteer already claimed this task.")

        updated = self.tasks.claim(task_id, identity.user_id, utc_now_iso())
        return to_task(updated)

    def update_status(self, identity: Identity, task_id: str, target: str) -> TaskOut:
        if identity.role is not Role.VOLUNTEER:
            raise Forbidden("Only volunteers can update a route.")

        task = self.tasks.require(task_id)
        if task.get("claimedBy") != identity.user_id:
            raise Forbidden("This task is not assigned to you.")

        if target == "picked_up":
            from_status = "claimed"
        elif target == "delivered":
            from_status = "picked_up"
        else:
            raise Conflict("Unsupported task status change.")

        updated = self.tasks.transition(
            task_id,
            volunteer_id=identity.user_id,
            from_status=from_status,
            to_status=target,
            updated_at=utc_now_iso(),
        )

        if target == "delivered":
            self._record_delivery(updated, identity)

        return to_task(updated)

    def _record_delivery(self, task: dict, identity: Identity) -> None:
        quantity = int(task.get("quantity", 0))
        category = str(task.get("category", "blanket"))
        items = f"{quantity} {_CATEGORY_PLURAL.get(category, category)}"

        delivery = {
            "deliveryId": new_id("DLV"),
            "reference": new_id("BR"),
            "taskId": str(task.get("taskId", "")),
            "shelterId": str(task.get("shelterId", "")),
            "shelterName": str(task.get("shelterName", "")),
            "volunteerId": identity.user_id,
            "volunteerName": identity.name,
            "items": items,
            "status": "delivered",
            "scheduledFor": today_iso(),
            "completedAt": display_timestamp(),
            "createdAt": utc_now_iso(),
        }

        try:
            self.deliveries.create(delivery)
        except AppError:
            raise
        except Exception as error:  # noqa: BLE001
            logger.warning(
                "delivery_record_failed",
                extra={"task_id": delivery["taskId"], "error": type(error).__name__},
            )
