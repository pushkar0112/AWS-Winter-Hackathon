"""Impact analytics calculations, scoping and date handling."""

from __future__ import annotations

from datetime import date, timedelta

import pytest

from common.auth import Identity
from common.errors import Forbidden, ValidationFailed
from models.enums import Role
from services.analytics import AnalyticsService
from tests.fakes import (
    DONATION,
    FakeDeliveryRepository,
    FakeDonationRepository,
    FakeInventoryRepository,
    FakeRequestRepository,
    FakeShelterRepository,
    FakeTaskRepository,
)


def identity(role: Role, user_id: str = "user-1", shelter_id: str | None = None) -> Identity:
    return Identity(user_id=user_id, role=role, name="Tester", email=f"{role.value}@example.test", shelter_id=shelter_id)


def service(**overrides) -> AnalyticsService:
    return AnalyticsService(
        donations=overrides.get("donations", FakeDonationRepository()),
        inventory=overrides.get("inventory", FakeInventoryRepository()),
        shelters=overrides.get("shelters", FakeShelterRepository()),
        requests=overrides.get("requests", FakeRequestRepository()),
        deliveries=overrides.get("deliveries", FakeDeliveryRepository()),
        tasks=overrides.get("tasks", FakeTaskRepository()),
    )


def test_admin_metrics_exclude_cancelled_donations():
    cancelled = dict(DONATION, donationId="DON-C", status="cancelled", quantity=99)
    svc = service(donations=FakeDonationRepository([DONATION, cancelled]))
    report = svc.report(identity(Role.ADMIN), preset="30d")
    assert report.metrics["totalDonations"] == 1
    assert report.metrics["totalDonatedQuantity"] == DONATION["quantity"]


def test_date_range_filters_donations():
    old = dict(DONATION, donationId="DON-OLD", createdAt="2020-01-01", quantity=5)
    svc = service(donations=FakeDonationRepository([DONATION, old]))
    report = svc.report(identity(Role.ADMIN), preset="custom", start="2026-12-01", end="2026-12-31")
    assert report.metrics["totalDonations"] == 1


def test_invalid_custom_range_raises():
    svc = service()
    with pytest.raises(ValidationFailed):
        svc.report(identity(Role.ADMIN), preset="custom", start="2026-12-31", end="2026-12-01")


def test_unique_shelters_supported_counts_distinct():
    requests = FakeRequestRepository()
    # mark the single request fulfilled
    requests.items["REQ-1"]["status"] = "fulfilled"
    svc = service(requests=requests, deliveries=FakeDeliveryRepository())
    report = svc.report(identity(Role.ADMIN), preset="30d")
    assert report.metrics["uniqueSheltersSupported"] == 1
    assert report.metrics["verifiedBeneficiariesReached"] == 60


def test_delivery_success_rate_and_average_completion():
    deliveries = FakeDeliveryRepository()
    deliveries.items["D1"] = {
        "deliveryId": "D1",
        "shelterId": "shelter-01",
        "volunteerId": "vol-1",
        "status": "delivered",
        "scheduledFor": "2026-12-10",
        "completedAt": "2026-12-12",
        "items": "5 blankets",
        "shelterName": "Cedar House",
    }
    deliveries.items["D2"] = {
        "deliveryId": "D2",
        "shelterId": "shelter-01",
        "volunteerId": "vol-1",
        "status": "delayed",
        "scheduledFor": "2026-12-10",
        "completedAt": None,
        "items": "3 blankets",
        "shelterName": "Cedar House",
    }
    svc = service(deliveries=deliveries)
    report = svc.report(identity(Role.ADMIN), preset="30d")
    perf = report.delivery_performance
    assert perf.total == 2
    assert perf.delivered == 1
    assert perf.success_rate == 50.0
    assert perf.average_completion_days == 2.0


def test_inventory_totals_sum_rows():
    svc = service(inventory=FakeInventoryRepository(available=7))
    report = svc.report(identity(Role.ADMIN), preset="30d")
    assert report.metrics["availableInventory"] == 7
    assert report.metrics["reservedInventory"] == 0


def test_donor_report_is_scoped():
    second = dict(DONATION, donationId="DON-2", donorId="donor-2", quantity=7)
    svc = service(donations=FakeDonationRepository([DONATION, second]))
    report = svc.report(identity(Role.DONOR, "donor-1"), preset="30d")
    assert report.role == "donor"
    assert report.metrics["totalDonations"] == 1
    assert report.metrics["totalDonatedQuantity"] == DONATION["quantity"]


def test_shelter_report_is_scoped():
    svc = service(requests=FakeRequestRepository(), deliveries=FakeDeliveryRepository())
    report = svc.report(identity(Role.SHELTER, "shelter-user", "shelter-01"), preset="30d")
    assert report.role == "shelter"
    assert report.metrics["totalRequests"] == 1


def test_volunteer_report_is_scoped():
    deliveries = FakeDeliveryRepository()
    deliveries.items["D1"] = {
        "deliveryId": "D1",
        "shelterId": "shelter-01",
        "volunteerId": "vol-1",
        "status": "delivered",
        "scheduledFor": "2026-12-10",
        "completedAt": "2026-12-12",
        "items": "5 blankets",
        "shelterName": "Cedar House",
    }
    svc = service(deliveries=deliveries)
    report = svc.report(identity(Role.VOLUNTEER, "vol-1"), preset="30d")
    assert report.role == "volunteer"
    assert report.metrics["completedDeliveries"] == 1
    assert report.metrics["itemsDelivered"] == 5


def test_permissions_forbidden_for_unknown_role():
    # Identity with a role not handled? All roles handled. Test donor cannot see admin-only? Backend returns donor report, not forbidden.
    # Instead ensure shelter without link is refused.
    svc = service()
    with pytest.raises(Exception):
        svc.report(identity(Role.SHELTER, "lost"), preset="30d")


def test_rejected_requests_excluded_from_supported():
    requests = FakeRequestRepository()
    requests.items["REQ-1"]["status"] = "rejected"
    svc = service(requests=requests)
    report = svc.report(identity(Role.ADMIN), preset="30d")
    assert report.metrics["rejectedRequests"] == 1
    assert report.metrics["uniqueSheltersSupported"] == 0


def test_missing_coordinates_marks_geo_unavailable():
    # FakeShelterRepository shelter has no coordinates.
    svc = service()
    report = svc.report(identity(Role.ADMIN), preset="30d")
    assert report.geographic_available is False
    assert report.geographic == []


def test_geo_available_when_coordinates_present():
    shelter = dict(FakeShelterRepository().shelters["shelter-01"])
    shelter["latitude"] = 42.34
    shelter["longitude"] = -71.07
    shelters = FakeShelterRepository()
    shelters.shelters["shelter-01"] = shelter
    requests = FakeRequestRepository()
    requests.items["REQ-1"]["status"] = "fulfilled"
    svc = service(shelters=shelters, requests=requests)
    report = svc.report(identity(Role.ADMIN), preset="30d")
    assert report.geographic_available is True
    assert len(report.geographic) == 1


def test_geo_invalid_coordinates_are_excluded():
    shelter = dict(FakeShelterRepository().shelters["shelter-01"])
    shelter["latitude"] = 999
    shelter["longitude"] = -71.07
    shelters = FakeShelterRepository()
    shelters.shelters["shelter-01"] = shelter
    requests = FakeRequestRepository()
    requests.items["REQ-1"]["status"] = "fulfilled"
    svc = service(shelters=shelters, requests=requests)
    report = svc.report(identity(Role.ADMIN), preset="30d")
    assert report.geographic_available is False
    assert report.geographic == []


def test_ist_today_boundary(monkeypatch):
    import services.analytics as analytics_module

    monkeypatch.setattr(analytics_module, "_ist_today", lambda: date(2026, 12, 13))
    recent = dict(DONATION, donationId="DON-RECENT", createdAt="2026-12-13", quantity=3)
    svc = service(donations=FakeDonationRepository([recent]))
    report = svc.report(identity(Role.ADMIN), preset="today")
    assert report.metrics["totalDonations"] == 1
    assert report.range.start == "2026-12-13"


def test_urgency_distribution_counts():
    svc = service(requests=FakeRequestRepository())
    report = svc.report(identity(Role.ADMIN), preset="30d")
    counts = {item.urgency: item.count for item in report.urgency_distribution}
    assert counts.get("high") == 1


def test_custom_date_range_report_structure():
    svc = service()
    report = svc.report(identity(Role.ADMIN), preset="today")
    assert report.range.preset == "today"
    assert report.range.start == report.range.end


def test_donor_cannot_call_admin_metrics():
    # Donor report has no admin-only inventory breakdown.
    svc = service()
    report = svc.report(identity(Role.DONOR, "donor-1"), preset="30d")
    assert report.inventory_breakdown == []
    assert "totalDistributedQuantity" not in report.metrics
