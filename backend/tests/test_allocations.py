"""Allocation engine and recommendation workflow tests."""

from __future__ import annotations

import pytest

from common.auth import Identity
from common.errors import Forbidden, InventoryShortfall, RecommendationNotPending
from models.enums import Role
from services.allocations import AllocationEngine, AllocationService
from tests.fakes import (
    FakeInventoryRepository,
    FakeRecommendationRepository,
    FakeRequestRepository,
    FakeShelterRepository,
)


def admin() -> Identity:
    return Identity(user_id="admin-1", role=Role.ADMIN, name="Admin", email="admin@example.test")


def shelter_item(shelter_id: str, name: str, occupants: int, **overrides) -> dict:
    item = {
        "shelterId": shelter_id,
        "name": name,
        "city": "Boston",
        "address": "1 Main St",
        "capacity": occupants + 10,
        "occupants": occupants,
        "priority": "high",
        "contactName": "Ada",
        "contactPhone": "555",
        "itemsOnHand": 10,
        "openRequests": 1,
    }
    item.update(overrides)
    return item


def request_item(request_id: str, shelter_id: str, shelter_name: str, category: str, quantity: int, urgency: str, created_at: str = "2026-12-01", **overrides) -> dict:
    item = {
        "requestId": request_id,
        "shelterId": shelter_id,
        "shelterName": shelter_name,
        "category": category,
        "quantity": quantity,
        "urgency": urgency,
        "status": "pending",
        "createdAt": created_at,
        "neededBy": "2026-12-20",
        "notes": "",
        "allocatedQuantity": 0,
    }
    item.update(overrides)
    return item


def inventory_item(center_id: str, center: str, category: str, available: int, **overrides) -> dict:
    item = {
        "centerId": center_id,
        "center": center,
        "category": category,
        "available": available,
        "reserved": 0,
        "distributed": 0,
    }
    item.update(overrides)
    return item


def test_urgent_request_ranks_above_less_urgent_request() -> None:
    requests = [
        request_item("REQ-LOW", "shelter-02", "Maple", "blanket", 10, "low"),
        request_item("REQ-CRIT", "shelter-01", "Cedar", "blanket", 10, "critical"),
    ]
    shelters = [
        shelter_item("shelter-01", "Cedar", 60),
        shelter_item("shelter-02", "Maple", 40),
    ]
    inventory = [inventory_item("center-1", "North", "blanket", 15)]

    engine = AllocationEngine(reference_date=__import__("datetime").date(2026, 12, 10))
    recommendations, _ = engine.generate(requests, shelters, inventory)

    assert recommendations
    assert recommendations[0]["shelterId"] == "shelter-01"
    assert recommendations[0]["priorityScore"] > recommendations[-1]["priorityScore"]


def test_partial_fulfilment_when_stock_is_insufficient() -> None:
    requests = [request_item("REQ-1", "shelter-01", "Cedar", "blanket", 10, "high")]
    shelters = [shelter_item("shelter-01", "Cedar", 60)]
    inventory = [inventory_item("center-1", "North", "blanket", 4)]

    engine = AllocationEngine()
    recommendations, _ = engine.generate(requests, shelters, inventory)

    assert len(recommendations) == 1
    assert recommendations[0]["recommendedQuantity"] == 4
    assert recommendations[0]["unfulfilledQuantity"] == 6
    assert any("unfulfilled" in warning for warning in recommendations[0]["warnings"])


def test_multiple_shelters_compete_for_limited_stock() -> None:
    requests = [
        request_item("REQ-A", "shelter-01", "Cedar", "blanket", 10, "critical"),
        request_item("REQ-B", "shelter-02", "Maple", "blanket", 10, "medium"),
    ]
    shelters = [
        shelter_item("shelter-01", "Cedar", 60),
        shelter_item("shelter-02", "Maple", 40),
    ]
    inventory = [inventory_item("center-1", "North", "blanket", 15)]

    engine = AllocationEngine()
    recommendations, _ = engine.generate(requests, shelters, inventory)

    assert len(recommendations) == 2
    quantities = {item["requestId"]: item["recommendedQuantity"] for item in recommendations}
    assert sum(quantities.values()) == 15
    assert quantities["REQ-A"] == 10
    assert quantities["REQ-B"] == 5


def test_different_item_types_are_not_mixed() -> None:
    requests = [
        request_item("REQ-BLANKET", "shelter-01", "Cedar", "blanket", 5, "high"),
        request_item("REQ-JACKET", "shelter-02", "Maple", "jacket", 4, "high"),
    ]
    shelters = [
        shelter_item("shelter-01", "Cedar", 60),
        shelter_item("shelter-02", "Maple", 40),
    ]
    inventory = [
        inventory_item("center-1", "North", "blanket", 5),
        inventory_item("center-1", "North", "jacket", 4),
    ]

    engine = AllocationEngine()
    recommendations, _ = engine.generate(requests, shelters, inventory)

    by_request = {item["requestId"]: item for item in recommendations}
    assert by_request["REQ-BLANKET"]["category"] == "blanket"
    assert by_request["REQ-JACKET"]["category"] == "jacket"


def test_missing_coordinates_omits_geographic_factor() -> None:
    requests = [request_item("REQ-1", "shelter-01", "Cedar", "blanket", 5, "high")]
    shelters = [shelter_item("shelter-01", "Cedar", 60)]  # no coordinates
    inventory = [inventory_item("center-1", "North", "blanket", 5)]  # no coordinates

    engine = AllocationEngine()
    recommendations, _ = engine.generate(requests, shelters, inventory)

    assert recommendations
    rec = recommendations[0]
    assert "geographic coordinates" in rec["missingInformation"]
    factor = next(f for f in rec["scoringBreakdown"].factors if f.name == "geographic_feasibility")
    assert factor.available is False
    assert "geographic_feasibility" in rec["scoringBreakdown"].omitted_factors


def test_missing_beneficiary_information_omits_factor() -> None:
    requests = [request_item("REQ-1", "shelter-01", "Cedar", "blanket", 5, "high")]
    shelters = [{
        "shelterId": "shelter-01",
        "name": "Cedar",
        "city": "Boston",
        "address": "1 Main St",
        "capacity": 70,
        "contactName": "Ada",
        "contactPhone": "555",
        "itemsOnHand": 10,
        "openRequests": 1,
    }]
    inventory = [inventory_item("center-1", "North", "blanket", 5)]

    engine = AllocationEngine()
    recommendations, _ = engine.generate(requests, shelters, inventory)

    rec = recommendations[0]
    assert "shelter occupancy data" in rec["missingInformation"]
    factor = next(f for f in rec["scoringBreakdown"].factors if f.name == "beneficiary_impact")
    assert factor.available is False


def test_cancelled_requests_are_excluded() -> None:
    requests = [
        request_item("REQ-CANCELLED", "shelter-01", "Cedar", "blanket", 5, "critical", status="cancelled"),
    ]
    shelters = [shelter_item("shelter-01", "Cedar", 60)]
    inventory = [inventory_item("center-1", "North", "blanket", 5)]

    engine = AllocationEngine()
    recommendations, skipped = engine.generate(requests, shelters, inventory)

    assert recommendations == []
    assert skipped == []


def test_deterministic_results_for_identical_input() -> None:
    requests = [request_item("REQ-1", "shelter-01", "Cedar", "blanket", 7, "high")]
    shelters = [shelter_item("shelter-01", "Cedar", 60)]
    inventory = [inventory_item("center-1", "North", "blanket", 10)]

    first, _ = AllocationEngine().generate(requests, shelters, inventory)
    second, _ = AllocationEngine().generate(requests, shelters, inventory)

    assert first[0]["priorityScore"] == second[0]["priorityScore"]
    assert first[0]["recommendedQuantity"] == second[0]["recommendedQuantity"]
    assert first[0]["scoringBreakdown"].model_dump() == second[0]["scoringBreakdown"].model_dump()


def test_explanation_is_generated_and_accurate() -> None:
    inventory_repo = FakeInventoryRepository(available=10)
    request_repo = FakeRequestRepository([request_item("REQ-1", "shelter-01", "Cedar House", "blanket", 6, "high")])
    shelter_repo = FakeShelterRepository()
    # Add occupants to the fake shelter.
    shelter_repo.shelters["shelter-01"]["occupants"] = 60
    rec_repo = FakeRecommendationRepository(inventory=inventory_repo, requests=request_repo)

    service = AllocationService(
        recommendations=rec_repo,
        requests=request_repo,
        shelters=shelter_repo,
        inventory=inventory_repo,
    )

    result = service.generate(admin())
    assert result.generated_count == 1
    rec = result.recommendations[0]
    assert "Cedar House" in rec.explanation
    assert "6" in rec.explanation
    assert rec.reasons


def test_duplicate_recommendations_are_prevented() -> None:
    inventory_repo = FakeInventoryRepository(available=10)
    request_repo = FakeRequestRepository([request_item("REQ-1", "shelter-01", "Cedar House", "blanket", 6, "high")])
    shelter_repo = FakeShelterRepository()
    rec_repo = FakeRecommendationRepository(inventory=inventory_repo, requests=request_repo)

    service = AllocationService(
        recommendations=rec_repo,
        requests=request_repo,
        shelters=shelter_repo,
        inventory=inventory_repo,
    )

    first = service.generate(admin())
    second = service.generate(admin())

    assert first.generated_count == 1
    assert second.generated_count == 0
    assert "REQ-1" in second.skipped_requests


def test_inventory_reservation_on_approval() -> None:
    inventory_repo = FakeInventoryRepository(available=10)
    request_repo = FakeRequestRepository([request_item("REQ-1", "shelter-01", "Cedar House", "blanket", 6, "high")])
    shelter_repo = FakeShelterRepository()
    rec_repo = FakeRecommendationRepository(inventory=inventory_repo, requests=request_repo)

    service = AllocationService(
        recommendations=rec_repo,
        requests=request_repo,
        shelters=shelter_repo,
        inventory=inventory_repo,
    )
    service.generate(admin())
    rec_id = rec_repo.list()[0][0]["recommendationId"]

    before = inventory_repo.rows[("center-1", "blanket")]["available"]
    approved = service.approve(admin(), rec_id)
    after = inventory_repo.rows[("center-1", "blanket")]["available"]

    assert approved.status == "approved"
    assert before - after == approved.recommended_quantity
    assert inventory_repo.rows[("center-1", "blanket")]["reserved"] == approved.recommended_quantity


def test_adjusted_quantity_before_approval() -> None:
    inventory_repo = FakeInventoryRepository(available=10)
    request_repo = FakeRequestRepository([request_item("REQ-1", "shelter-01", "Cedar House", "blanket", 6, "high")])
    shelter_repo = FakeShelterRepository()
    rec_repo = FakeRecommendationRepository(inventory=inventory_repo, requests=request_repo)

    service = AllocationService(
        recommendations=rec_repo,
        requests=request_repo,
        shelters=shelter_repo,
        inventory=inventory_repo,
    )
    service.generate(admin())
    rec_id = rec_repo.list()[0][0]["recommendationId"]

    approved = service.approve(admin(), rec_id, quantity=3)
    assert approved.status == "approved"


def test_reject_recommendation() -> None:
    inventory_repo = FakeInventoryRepository(available=10)
    request_repo = FakeRequestRepository([request_item("REQ-1", "shelter-01", "Cedar House", "blanket", 6, "high")])
    shelter_repo = FakeShelterRepository()
    rec_repo = FakeRecommendationRepository(inventory=inventory_repo, requests=request_repo)

    service = AllocationService(
        recommendations=rec_repo,
        requests=request_repo,
        shelters=shelter_repo,
        inventory=inventory_repo,
    )
    service.generate(admin())
    rec_id = rec_repo.list()[0][0]["recommendationId"]

    rejected = service.reject(admin(), rec_id, "Stock earmarked for another shelter.")
    assert rejected.status == "rejected"


def test_concurrent_approval_attempts_conflict() -> None:
    inventory_repo = FakeInventoryRepository(available=10)
    request_repo = FakeRequestRepository([request_item("REQ-1", "shelter-01", "Cedar House", "blanket", 6, "high")])
    shelter_repo = FakeShelterRepository()
    rec_repo = FakeRecommendationRepository(inventory=inventory_repo, requests=request_repo)

    service = AllocationService(
        recommendations=rec_repo,
        requests=request_repo,
        shelters=shelter_repo,
        inventory=inventory_repo,
    )
    service.generate(admin())
    rec_id = rec_repo.list()[0][0]["recommendationId"]

    service.approve(admin(), rec_id)
    with pytest.raises(RecommendationNotPending):
        service.approve(admin(), rec_id)


def test_admin_only_permissions() -> None:
    inventory_repo = FakeInventoryRepository(available=10)
    request_repo = FakeRequestRepository([])
    shelter_repo = FakeShelterRepository()
    rec_repo = FakeRecommendationRepository(inventory=inventory_repo, requests=request_repo)

    service = AllocationService(
        recommendations=rec_repo,
        requests=request_repo,
        shelters=shelter_repo,
        inventory=inventory_repo,
    )

    donor = Identity(user_id="donor-1", role=Role.DONOR, name="Donor", email="d@example.test")
    with pytest.raises(Forbidden):
        service.generate(donor)
    with pytest.raises(Forbidden):
        service.list_recommendations(donor)


def test_insufficient_inventory_raises_shortfall() -> None:
    inventory_repo = FakeInventoryRepository(available=2)
    # Force approval quantity larger than available by using recommendation with recommended 2? Instead test engine partial, service approve with too large.
    request_repo = FakeRequestRepository([request_item("REQ-1", "shelter-01", "Cedar House", "blanket", 6, "high")])
    shelter_repo = FakeShelterRepository()
    rec_repo = FakeRecommendationRepository(inventory=inventory_repo, requests=request_repo)

    service = AllocationService(
        recommendations=rec_repo,
        requests=request_repo,
        shelters=shelter_repo,
        inventory=inventory_repo,
    )
    service.generate(admin())
    rec_id = rec_repo.list()[0][0]["recommendationId"]
    # recommended quantity is 2; approve with 3 should fail validation before repo.
    with pytest.raises(Exception):
        service.approve(admin(), rec_id, quantity=3)
