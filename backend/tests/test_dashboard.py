"""Dashboard summaries must only contain the caller's data."""

from __future__ import annotations

from common.auth import Identity
from models.enums import Role
from services.dashboard import DashboardService
from tests.fakes import (
    DONATION,
    FakeDeliveryRepository,
    FakeDonationRepository,
    FakeInventoryRepository,
    FakeRequestRepository,
    FakeShelterRepository,
    FakeTaskRepository,
)


def build_service() -> DashboardService:
    return DashboardService(
        donations=FakeDonationRepository(
            [
                DONATION,
                dict(DONATION, donationId="DON-2", donorId="donor-2", quantity=7),
            ]
        ),
        inventory=FakeInventoryRepository(),
        shelters=FakeShelterRepository(),
        requests=FakeRequestRepository(),
        deliveries=FakeDeliveryRepository(),
        tasks=FakeTaskRepository(),
    )


def identity(role: Role, user_id: str = "user-1", shelter_id: str | None = None) -> Identity:
    return Identity(
        user_id=user_id,
        role=role,
        name="Test User",
        email=None,
        shelter_id=shelter_id,
    )


def test_donor_summary_counts_only_own_donations():
    summary = build_service().summary(identity(Role.DONOR, "donor-1"))

    assert summary.role == "donor"
    assert summary.metrics["totalDonations"] == 1
    assert summary.metrics["itemsGiven"] == DONATION["quantity"]
    assert [item.id for item in summary.recent_donations] == ["DON-1"]


def test_shelter_summary_is_scoped_to_the_shelter():
    summary = build_service().summary(
        identity(Role.SHELTER, "shelter-user", "shelter-01")
    )

    assert summary.role == "shelter"
    assert summary.metrics["openRequests"] == 1
    assert summary.metrics["residentsTonight"] == 60
    assert [item.shelter_id for item in summary.critical_requests] == ["shelter-01"]


def test_shelter_without_a_link_is_refused():
    from common.errors import Forbidden

    import pytest

    with pytest.raises(Forbidden):
        build_service().summary(identity(Role.SHELTER, "lost-user"))


def test_admin_summary_has_platform_metrics():
    summary = build_service().summary(identity(Role.ADMIN, "admin-1"))

    assert summary.role == "admin"
    assert summary.metrics["totalDonations"] == 2
    assert summary.metrics["availableBlankets"] == 50
    assert summary.metrics["activeShelters"] == 1
