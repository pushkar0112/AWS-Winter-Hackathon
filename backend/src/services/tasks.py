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
from services.notification_service import NotificationService

logger = get_logger("blanketrun.tasks")

_CATEGORY_PLURAL = {"blanket": "blankets", "jacket": "jackets", "sweater": "sweaters"}


class TaskService:
    def __init__(
        self,
        tasks: TaskRepository | None = None,
        deliveries: DeliveryRepository | None = None,
        notifications: NotificationService | None = None,
    ) -> None:
        self.tasks = tasks or TaskRepository()
        self.deliveries = deliveries or DeliveryRepository()
        self.notifications = notifications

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
        if self.notifications is not None:
            self.notifications.emit(
                recipient_id=identity.user_id,
                category="delivery",
                title="Delivery claimed",
                message=f"You claimed task {task_id}.",
                related_type="task",
                related_id=task_id,
                idempotency_key=f"task_claimed:{task_id}:{identity.user_id}",
            )
            self.notifications.emit(
                recipient_id="admin",
                category="delivery",
                title="Delivery claimed",
                message=f"Task {task_id} claimed by {identity.name}.",
                related_type="task",
                related_id=task_id,
                idempotency_key=f"task_claimed_admin:{task_id}:{identity.user_id}",
            )
            self.notifications.record_activity(
                actor=identity,
                action="delivery_claimed",
                entity_type="task",
                entity_id=task_id,
                summary=f"Task {task_id} claimed.",
                volunteer_id=identity.user_id,
                to_status="claimed",
                idempotency_key=f"activity:delivery_claimed:{task_id}:{identity.user_id}",
            )
        return to_task(updated)

    def cancel(self, identity: Identity, task_id: str, reason: str | None = None) -> TaskOut:
        return self.cancel_task(identity, task_id, reason)

    def cancel_task(self, identity: Identity, task_id: str, reason: str | None = None) -> TaskOut:
        if identity.role not in (Role.VOLUNTEER, Role.ADMIN):
            raise Forbidden("Only volunteers and administrators can cancel tasks.")

        task = self.tasks.require(task_id)
        if identity.role is Role.VOLUNTEER and task.get("claimedBy") not in (None, identity.user_id):
            raise Forbidden("This task is not assigned to you.")
        if task.get("status") in ("delivered", "cancelled"):
            raise Conflict("This task is already closed.")

        volunteer_id = identity.user_id if identity.role is Role.VOLUNTEER else task.get("claimedBy")
        updated = self.tasks.cancel(task_id, volunteer_id, utc_now_iso())

        if self.notifications is not None:
            action_name = "delivery_cancelled"
            self.notifications.emit(
                recipient_id=identity.user_id,
                category="delivery",
                title="Delivery cancelled",
                message=f"Task {task_id} cancelled. {reason or ''}".strip(),
                related_type="task",
                related_id=task_id,
                idempotency_key=f"delivery_cancelled:{task_id}:{identity.user_id}",
                critical=True,
            )
            self.notifications.emit(
                recipient_id="admin",
                category="delivery",
                title="Delivery cancelled",
                message=f"Task {task_id} cancelled by {identity.name}.",
                related_type="task",
                related_id=task_id,
                idempotency_key=f"delivery_cancelled_admin:{task_id}:{identity.user_id}",
                critical=True,
            )
            shelter_id = str(updated.get("shelterId")) if updated.get("shelterId") else None
            if shelter_id:
                self.notifications.emit(
                    recipient_id=shelter_id,
                    category="delivery",
                    title="Delivery cancelled",
                    message=f"Delivery for task {task_id} was cancelled.",
                    related_type="task",
                    related_id=task_id,
                    idempotency_key=f"delivery_cancelled_shelter:{task_id}",
                    critical=True,
                )
            self.notifications.record_activity(
                actor=identity,
                action=action_name,
                entity_type="task",
                entity_id=task_id,
                summary=f"Task {task_id} cancelled.",
                volunteer_id=identity.user_id,
                from_status=task.get("status"),
                to_status="cancelled",
                idempotency_key=f"activity:delivery_cancelled:{task_id}:{identity.user_id}",
            )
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

        if self.notifications is not None:
            action_name = "delivery_picked_up" if target == "picked_up" else "delivery_completed"
            title = "Delivery picked up" if target == "picked_up" else "Delivery completed"
            self.notifications.emit(
                recipient_id=identity.user_id,
                category="delivery",
                title=title,
                message=f"Task {task_id} {target.replace('_', ' ')}.\n",
                related_type="task",
                related_id=task_id,
                idempotency_key=f"{action_name}:{task_id}:{identity.user_id}",
            )
            self.notifications.emit(
                recipient_id="admin",
                category="delivery",
                title=title,
                message=f"Task {task_id} {target.replace('_', ' ')} by {identity.name}.",
                related_type="task",
                related_id=task_id,
                idempotency_key=f"{action_name}_admin:{task_id}:{identity.user_id}",
            )
            self.notifications.record_activity(
                actor=identity,
                action=action_name,
                entity_type="task",
                entity_id=task_id,
                summary=f"Task {task_id} {target.replace('_', ' ')}.",
                volunteer_id=identity.user_id,
                from_status=from_status,
                to_status=target,
                idempotency_key=f"activity:{action_name}:{task_id}:{identity.user_id}",
            )

        if target == "delivered":
            self._record_delivery(updated, identity)
            if self.notifications is not None:
                shelter_id = str(updated.get("shelterId")) if updated.get("shelterId") else None
                if shelter_id:
                    self.notifications.emit(
                        recipient_id=shelter_id,
                        category="delivery",
                        title="Delivery completed",
                        message=f"Delivery for task {task_id} completed.",
                        related_type="task",
                        related_id=task_id,
                        idempotency_key=f"delivery_completed_shelter:{task_id}",
                    )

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
