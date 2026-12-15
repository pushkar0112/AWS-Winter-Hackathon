"""Business rules: scoping, approval, claims and transitions."""

from __future__ import annotations

import pytest

from common.auth import Identity
from common.errors import Conflict, Forbidden, InventoryShortfall
from models.enums import Role
from models.schemas import DonationCreate, ShelterRequestCreate
from services.donations import DonationService
from services.requests import RequestService
from services.tasks import TaskService
from tests.fakes import (
    DONATION,
    FakeCenterRepository,
    FakeDeliveryRepository,
    FakeDonationRepository,
    FakeInventoryRepository,
    FakeRequestRepository,
    FakeShelterRepository,
    FakeTaskRepository,
)


def identity(
    role: Role, user_id: str = "user-1", shelter_id: str | None = None
) -> Identity:
    return Identity(
        user_id=user_id,
        role=role,
        name=f"{role.value.title()} User",
        email=f"{role.value}@example.test",
        shelter_id=shelter_id,
    )


def donation_payload(**overrides) -> DonationCreate:
    data = {
        "category": "blanket",
        "quantity": 5,
        "condition": "new",
        "collection_center_id": "center-1",
        "notes": "Box of wool blankets",
    }
    data.update(overrides)
    return DonationCreate(**data)


# -- donations ---------------------------------------------------------------


def test_donor_can_create_donation():
    second = dict(DONATION, donationId="DON-2", donorId="donor-2")
    service = DonationService(
        donations=FakeDonationRepository([DONATION, second]),
        centers=FakeCenterRepository(),
    )

    created = service.create(identity(Role.DONOR, "donor-9"), donation_payload())

    assert created.status.value == "pending"
    assert created.donor_id == "donor-9"
    assert created.collection_center == "North Depot"
    # Photos are added after the donation exists, through the upload flow.
    assert created.photo_count == 0
    assert created.photo_keys == []


def test_donor_list_is_scoped_to_the_caller():
    second = dict(DONATION, donationId="DON-2", donorId="donor-2")
    service = DonationService(
        donations=FakeDonationRepository([DONATION, second]),
        centers=FakeCenterRepository(),
    )

    items, _ = service.list(identity(Role.DONOR, "donor-1"))

    assert [item.id for item in items] == ["DON-1"]


def test_shelter_cannot_list_donations():
    service = DonationService(
        donations=FakeDonationRepository(), centers=FakeCenterRepository()
    )

    with pytest.raises(Forbidden):
        service.list(identity(Role.SHELTER, "shelter-1", "shelter-01"))


def test_donor_cannot_read_another_donors_donation():
    service = DonationService(
        donations=FakeDonationRepository(), centers=FakeCenterRepository()
    )

    with pytest.raises(Forbidden):
        service.get(identity(Role.DONOR, "donor-2"), "DON-1")


# -- shelter requests --------------------------------------------------------


def request_service(available: int = 50, requests=None, shelters=None):
    inventory = FakeInventoryRepository(available=available)
    shelters = shelters or FakeShelterRepository()
    req_repo = requests or FakeRequestRepository()
    req_repo.inventory = inventory
    return (
        RequestService(
            requests=req_repo,
            shelters=shelters,
            inventory=inventory,
        ),
        inventory,
        shelters,
    )


def request_payload(**overrides) -> ShelterRequestCreate:
    data = {
        "category": "blanket",
        "quantity": 10,
        "urgency": "high",
        "needed_by": "2026-12-24",
        "notes": "",
    }
    data.update(overrides)
    return ShelterRequestCreate(**data)


def test_shelter_creates_request_and_counter_moves_up():
    service, _, shelters = request_service()

    created = service.create(
        identity(Role.SHELTER, "shelter-user", "shelter-01"), request_payload()
    )

    assert created.shelter_id == "shelter-01"
    assert created.status.value == "pending"
    assert shelters.adjustments == [("shelter-01", 1)]


def test_donor_cannot_create_request():
    service, _, _ = request_service()

    with pytest.raises(Forbidden):
        service.create(identity(Role.DONOR), request_payload())


def test_approve_reserves_stock_and_closes_counter():
    requests = FakeRequestRepository()
    service, _, shelters = request_service(requests=requests)

    decision = service.approve(identity(Role.ADMIN), "REQ-1")

    assert decision.request.status.value == "approved"
    assert decision.reserved_quantity == 10
    assert decision.inventory_center == "North Depot"
    assert requests.reservations == [
        {
            "requestId": "REQ-1",
            "centerId": "center-1",
            "category": "blanket",
            "quantity": 10,
        }
    ]
    assert shelters.adjustments[-1] == ("shelter-01", -1)


def test_approve_without_stock_raises_shortfall():
    service, inventory, _ = request_service(available=5)

    with pytest.raises(InventoryShortfall):
        service.approve(identity(Role.ADMIN), "REQ-1")

    assert inventory.rows[("center-1", "blanket")]["available"] == 5


def test_approve_twice_conflicts():
    service, _, _ = request_service()
    service.approve(identity(Role.ADMIN), "REQ-1")

    with pytest.raises(Conflict):
        service.approve(identity(Role.ADMIN), "REQ-1")


def test_receive_is_limited_to_the_owning_shelter():
    service, _, _ = request_service()
    service.approve(identity(Role.ADMIN), "REQ-1")

    with pytest.raises(Forbidden):
        service.receive(
            identity(Role.SHELTER, "other", "shelter-02"), "REQ-1"
        )

    fulfilled = service.receive(
        identity(Role.SHELTER, "owner", "shelter-01"), "REQ-1"
    )
    assert fulfilled.status.value == "fulfilled"


# -- tasks -------------------------------------------------------------------


def task_service():
    deliveries = FakeDeliveryRepository()
    return TaskService(tasks=FakeTaskRepository(), deliveries=deliveries), deliveries


def test_volunteer_claims_available_task():
    service, _ = task_service()

    task = service.claim(identity(Role.VOLUNTEER, "vol-1"), "TSK-1")

    assert task.status.value == "claimed"
    assert task.claimed_by == "vol-1"


def test_second_claim_conflicts():
    service, _ = task_service()
    service.claim(identity(Role.VOLUNTEER, "vol-1"), "TSK-1")

    with pytest.raises(Conflict):
        service.claim(identity(Role.VOLUNTEER, "vol-2"), "TSK-1")


def test_admin_cannot_claim():
    service, _ = task_service()

    with pytest.raises(Forbidden):
        service.claim(identity(Role.ADMIN), "TSK-1")


def test_status_change_requires_ownership():
    service, _ = task_service()
    service.claim(identity(Role.VOLUNTEER, "vol-1"), "TSK-1")

    with pytest.raises(Forbidden):
        service.update_status(identity(Role.VOLUNTEER, "vol-2"), "TSK-1", "picked_up")


def test_delivered_task_records_a_delivery():
    service, deliveries = task_service()
    service.claim(identity(Role.VOLUNTEER, "vol-1"), "TSK-1")
    service.update_status(identity(Role.VOLUNTEER, "vol-1"), "TSK-1", "picked_up")

    task = service.update_status(identity(Role.VOLUNTEER, "vol-1"), "TSK-1", "delivered")

    assert task.status.value == "delivered"
    assert len(deliveries.items) == 1
    record = next(iter(deliveries.items.values()))
    assert record["status"] == "delivered"
    assert record["items"] == "10 blankets"
    assert record["volunteerId"] == "vol-1"


def test_volunteer_task_list_hides_other_volunteers_claims():
    def task(task_id: str, **overrides):
        item = {
            "taskId": task_id,
            "title": task_id,
            "category": "blanket",
            "quantity": 1,
            "pickupCenter": "A",
            "pickupAddress": "A",
            "shelterName": "C",
            "shelterAddress": "C",
            "window": "09:00",
            "distanceKm": 1.0,
            "status": "available",
            "priority": "low",
        }
        item.update(overrides)
        return item

    tasks = FakeTaskRepository(
        [task("TSK-1"), task("TSK-2", status="claimed", claimedBy="vol-2")]
    )
    service = TaskService(tasks=tasks, deliveries=FakeDeliveryRepository())

    items = service.list(identity(Role.VOLUNTEER, "vol-1"))

    assert [item.id for item in items] == ["TSK-1"]
