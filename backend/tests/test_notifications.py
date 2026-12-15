"""Notification center and activity timeline tests."""

from __future__ import annotations

import pytest

from common.auth import Identity
from common.errors import Forbidden
from models.enums import Role
from services.notification_service import NotificationService
from tests.fakes import (
    FakeActivityRepository,
    FakeNotificationPreferenceRepository,
    FakeNotificationRepository,
)


def identity(role: Role, user_id: str = "user-1", shelter_id: str | None = None) -> Identity:
    return Identity(user_id=user_id, role=role, name="Tester", email=f"{role.value}@example.test", shelter_id=shelter_id)


def service() -> NotificationService:
    return NotificationService(
        notifications=FakeNotificationRepository(),
        activity=FakeActivityRepository(),
        preferences=FakeNotificationPreferenceRepository(),
    )


def test_emit_creates_notification():
    svc = service()
    created = svc.emit(
        recipient_id="admin",
        category="donation",
        title="Donation submitted",
        message="A donation was submitted.",
        idempotency_key="donation:1",
    )
    assert created is True
    items, unread = svc.list_notifications(identity(Role.ADMIN), unread_only=False)
    assert len(items) == 1
    assert unread == 1


def test_duplicate_event_is_idempotent():
    svc = service()
    first = svc.emit(
        recipient_id="admin",
        category="donation",
        title="Donation submitted",
        message="A donation was submitted.",
        idempotency_key="donation:1",
    )
    second = svc.emit(
        recipient_id="admin",
        category="donation",
        title="Donation submitted",
        message="A donation was submitted.",
        idempotency_key="donation:1",
    )
    assert first is True
    assert second is False
    items, _ = svc.list_notifications(identity(Role.ADMIN))
    assert len(items) == 1


def test_mark_read_and_mark_all_read():
    svc = service()
    svc.emit(recipient_id="admin", category="donation", title="T", message="M", idempotency_key="k1")
    svc.emit(recipient_id="admin", category="donation", title="T2", message="M2", idempotency_key="k2")
    items, _ = svc.list_notifications(identity(Role.ADMIN))
    first_id = items[0]["notificationId"]
    svc.mark_read(identity(Role.ADMIN), first_id)
    items, unread = svc.list_notifications(identity(Role.ADMIN))
    assert unread == 1
    updated = svc.mark_all_read(identity(Role.ADMIN))
    assert updated == 1
    _, unread = svc.list_notifications(identity(Role.ADMIN))
    assert unread == 0


def test_unread_count():
    svc = service()
    svc.emit(recipient_id="admin", category="donation", title="T", message="M", idempotency_key="k1")
    assert svc.unread_count(identity(Role.ADMIN)) == 1


def test_preferences_cannot_disable_critical():
    svc = service()
    pref = svc.update_preferences(identity(Role.DONOR, "donor-1"), ["donation"])
    assert "security" in pref["categories"]
    assert "operational_audit" in pref["categories"]


def test_preference_filters_noncritical_notifications():
    svc = service()
    svc.update_preferences(identity(Role.DONOR, "donor-1"), ["donation"])
    # delivery category disabled by default? Actually only donation enabled.
    created = svc.emit(
        recipient_id="donor-1",
        category="delivery",
        title="Delivery",
        message="Delivery update",
        idempotency_key="delivery:1",
    )
    assert created is False


def test_critical_notification_bypasses_preferences():
    svc = service()
    svc.update_preferences(identity(Role.DONOR, "donor-1"), ["donation"])
    created = svc.emit(
        recipient_id="donor-1",
        category="delivery",
        title="Delivery cancelled",
        message="Cancelled",
        idempotency_key="delivery:2",
        critical=True,
    )
    assert created is True


def test_cross_user_isolation():
    svc = service()
    svc.emit(recipient_id="user-1", category="donation", title="T", message="M", idempotency_key="k1")
    svc.emit(recipient_id="user-2", category="donation", title="T2", message="M2", idempotency_key="k2")
    items, _ = svc.list_notifications(identity(Role.DONOR, "user-1"))
    assert len(items) == 1
    assert items[0]["recipientId"] == "user-1"


def test_mark_read_wrong_recipient_forbidden():
    svc = service()
    svc.emit(recipient_id="user-2", category="donation", title="T", message="M", idempotency_key="k1")
    items, _ = svc.list_notifications(identity(Role.DONOR, "user-2"))
    nid = items[0]["notificationId"]
    with pytest.raises(Forbidden):
        svc.mark_read(identity(Role.DONOR, "user-1"), nid)


def test_activity_timeline_scoped():
    svc = service()
    admin = identity(Role.ADMIN, "admin-1")
    svc.record_activity(
        actor=admin,
        action="donation_submitted",
        entity_type="donation",
        entity_id="DON-1",
        summary="Donation submitted.",
        donor_id="donor-1",
        idempotency_key="act:1",
    )
    donor_items = svc.list_activity(identity(Role.DONOR, "donor-1"))
    assert len(donor_items) == 1
    other_items = svc.list_activity(identity(Role.DONOR, "donor-2"))
    assert len(other_items) == 0


def test_activity_duplicate_is_idempotent():
    svc = service()
    admin = identity(Role.ADMIN, "admin-1")
    first = svc.record_activity(
        actor=admin,
        action="donation_submitted",
        entity_type="donation",
        entity_id="DON-1",
        summary="Donation submitted.",
        idempotency_key="act:1",
    )
    second = svc.record_activity(
        actor=admin,
        action="donation_submitted",
        entity_type="donation",
        entity_id="DON-1",
        summary="Donation submitted.",
        idempotency_key="act:1",
    )
    assert first is True
    assert second is False
