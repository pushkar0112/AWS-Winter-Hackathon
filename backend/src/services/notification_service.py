"""Notification center, activity timeline and preference management."""

from __future__ import annotations

from typing import Any, Mapping

from common.auth import Identity
from common.clock import utc_now_iso
from common.errors import Forbidden, NotFound, ValidationFailed
from common.ids import new_id
from models.enums import Role
from models.schemas import ApiModel
from repositories.base import encode_cursor
from repositories.notifications import (
    ActivityRepository,
    NotificationPreferenceRepository,
    NotificationRepository,
)
from services.notifications import LocalNotificationProvider, NotificationProvider

CRITICAL_CATEGORIES = {"security", "operational_audit"}
ALL_CATEGORIES = {"donation", "request", "allocation", "delivery", "system", "security", "operational_audit"}


class NotificationService:
    def __init__(
        self,
        notifications: NotificationRepository | None = None,
        activity: ActivityRepository | None = None,
        preferences: NotificationPreferenceRepository | None = None,
        provider: NotificationProvider | None = None,
    ) -> None:
        self.notifications = notifications
        self.activity = activity
        self.preferences = preferences
        self.provider = provider or LocalNotificationProvider()

    # -- notifications -----------------------------------------------------

    def emit(
        self,
        *,
        recipient_id: str,
        category: str,
        title: str,
        message: str,
        related_type: str | None = None,
        related_id: str | None = None,
        idempotency_key: str | None = None,
        severity: str = "info",
        critical: bool = False,
    ) -> bool:
        if self.notifications is None:
            return False
        if not self._category_enabled(recipient_id, category, critical or severity == "critical"):
            return False

        key = idempotency_key or f"{category}:{recipient_id}:{related_type}:{related_id}:{title}"
        item = {
            "notificationId": new_id("NTF"),
            "recipientId": recipient_id,
            "category": category,
            "title": title,
            "message": message,
            "severity": severity,
            "read": False,
            "createdAt": utc_now_iso(),
            "relatedType": related_type,
            "relatedId": related_id,
            "idempotencyKey": key,
            "critical": bool(critical or severity == "critical"),
        }
        created = self.notifications.create_if_absent(item)
        if created:
            try:
                self.provider.notify(recipient_id, title, message)
            except Exception:  # noqa: BLE001
                pass
        return created

    def _category_enabled(self, recipient_id: str, category: str, critical: bool) -> bool:
        if critical or category in CRITICAL_CATEGORIES:
            return True
        if self.preferences is None:
            return True
        pref = self.preferences.get(recipient_id)
        if not pref:
            return True
        enabled = set(pref.get("categories") or [])
        if not enabled:
            return True
        return category in enabled

    def list_notifications(
        self, identity: Identity, *, unread_only: bool = False, limit: int = 50
    ) -> tuple[list[dict[str, Any]], int]:
        if self.notifications is None:
            return [], 0
        recipient_id = self._recipient_id(identity)
        items, _ = self.notifications.list_for_recipient(
            recipient_id, unread_only=unread_only, limit=limit
        )
        unread = self.notifications.count_unread(recipient_id)
        return items, unread

    def mark_read(self, identity: Identity, notification_id: str) -> dict[str, Any]:
        if self.notifications is None:
            raise NotFound("Notification not found.")
        recipient_id = self._recipient_id(identity)
        item = self.notifications.get(notification_id)
        if item.get("recipientId") != recipient_id:
            raise Forbidden("You can only update your own notifications.")
        return self.notifications.mark_read(notification_id, recipient_id, utc_now_iso())

    def mark_all_read(self, identity: Identity) -> int:
        if self.notifications is None:
            return 0
        recipient_id = self._recipient_id(identity)
        return self.notifications.mark_all_read(recipient_id, utc_now_iso())

    def unread_count(self, identity: Identity) -> int:
        if self.notifications is None:
            return 0
        return self.notifications.count_unread(self._recipient_id(identity))

    def update_preferences(self, identity: Identity, categories: list[str]) -> dict[str, Any]:
        if self.preferences is None:
            raise ValidationFailed("Notification preferences are not available.")
        cleaned = [category for category in categories if category in ALL_CATEGORIES]
        # Critical categories cannot be disabled.
        for category in CRITICAL_CATEGORIES:
            if category not in cleaned:
                cleaned.append(category)
        return self.preferences.save(identity.user_id, cleaned, utc_now_iso())

    def get_preferences(self, identity: Identity) -> dict[str, Any]:
        if self.preferences is None:
            return {"userId": identity.user_id, "categories": sorted(ALL_CATEGORIES)}
        pref = self.preferences.get(identity.user_id)
        if not pref:
            return {"userId": identity.user_id, "categories": sorted(ALL_CATEGORIES)}
        return pref

    # -- activity ----------------------------------------------------------

    def record_activity(
        self,
        *,
        actor: Identity,
        action: str,
        entity_type: str,
        entity_id: str,
        summary: str,
        donor_id: str | None = None,
        shelter_id: str | None = None,
        volunteer_id: str | None = None,
        from_status: str | None = None,
        to_status: str | None = None,
        idempotency_key: str | None = None,
    ) -> bool:
        if self.activity is None:
            return False
        key = idempotency_key or f"activity:{action}:{entity_type}:{entity_id}:{from_status}:{to_status}"
        item = {
            "activityId": new_id("ACT"),
            "createdAt": utc_now_iso(),
            "actorId": actor.user_id,
            "actorName": actor.name,
            "actorRole": actor.role.value,
            "action": action,
            "entityType": entity_type,
            "entityId": entity_id,
            "summary": summary,
            "donorId": donor_id,
            "shelterId": shelter_id,
            "volunteerId": volunteer_id,
            "fromStatus": from_status,
            "toStatus": to_status,
            "idempotencyKey": key,
        }
        try:
            self.activity.create(item)
            return True
        except Exception:  # noqa: BLE001
            return False

    def list_activity(self, identity: Identity, *, limit: int = 50) -> list[dict[str, Any]]:
        if self.activity is None:
            return []
        role = identity.role.value
        shelter_id = identity.shelter_id if identity.role is Role.SHELTER else None
        items, _ = self.activity.list_for_user(
            role=role, user_id=identity.user_id, shelter_id=shelter_id, limit=limit
        )
        return items

    def _recipient_id(self, identity: Identity) -> str:
        if identity.is_admin:
            return "admin"
        if identity.role is Role.SHELTER:
            return identity.require_shelter()
        return identity.user_id