"""Role-scoped dashboard summaries.

The payload mirrors what each dashboard needs, so one endpoint serves every
role without leaking another role's data.
"""

from __future__ import annotations

from common.auth import Identity
from common.clock import utc_now_iso
from common.errors import Forbidden
from models.enums import Role, URGENCY_ORDER
from models.schemas import DashboardSummaryOut
from repositories.deliveries import DeliveryRepository
from repositories.donations import DonationRepository
from repositories.inventory import InventoryRepository
from repositories.requests import RequestRepository
from repositories.shelters import ShelterRepository
from repositories.tasks import TaskRepository
from services.mappers import to_delivery, to_donation, to_request


class DashboardService:
    def __init__(
        self,
        donations: DonationRepository | None = None,
        inventory: InventoryRepository | None = None,
        shelters: ShelterRepository | None = None,
        requests: RequestRepository | None = None,
        deliveries: DeliveryRepository | None = None,
        tasks: TaskRepository | None = None,
    ) -> None:
        self.donations = donations or DonationRepository()
        self.inventory = inventory or InventoryRepository()
        self.shelters = shelters or ShelterRepository()
        self.requests = requests or RequestRepository()
        self.deliveries = deliveries or DeliveryRepository()
        self.tasks = tasks or TaskRepository()

    def summary(self, identity: Identity) -> DashboardSummaryOut:
        if identity.is_admin:
            return self._admin_summary(identity)
        if identity.role is Role.DONOR:
            return self._donor_summary(identity)
        if identity.role is Role.SHELTER:
            return self._shelter_summary(identity)
        if identity.role is Role.VOLUNTEER:
            return self._volunteer_summary(identity)
        raise Forbidden("This account has no dashboard.")

    # -- role summaries -----------------------------------------------------

    def _admin_summary(self, identity: Identity) -> DashboardSummaryOut:
        donations, _ = self.donations.list(limit=100)
        requests, _ = self.requests.list(limit=100)
        deliveries, _ = self.deliveries.list(limit=100)
        inventory = self.inventory.list_all()
        shelters = self.shelters.list()

        def available(category: str) -> int:
            return sum(
                int(row.get("available", 0))
                for row in inventory
                if str(row.get("category")) == category
            )

        open_requests = [item for item in requests if item.get("status") == "pending"]
        critical = sorted(
            [
                item
                for item in requests
                if item.get("status") in ("pending", "approved")
            ],
            key=lambda item: URGENCY_ORDER.get(str(item.get("urgency")), 9),
        )

        return DashboardSummaryOut(
            role="admin",
            generated_at=utc_now_iso(),
            metrics={
                "totalDonations": len(donations),
                "availableBlankets": available("blanket"),
                "availableJackets": available("jacket"),
                "activeShelters": len(shelters),
                "pendingRequests": len(open_requests),
                "completedDeliveries": sum(
                    1 for item in deliveries if item.get("status") == "delivered"
                ),
            },
            recent_donations=[to_donation(item) for item in donations[:5]],
            critical_requests=[to_request(item) for item in critical[:4]],
            recent_deliveries=[to_delivery(item) for item in deliveries[:5]],
        )

    def _donor_summary(self, identity: Identity) -> DashboardSummaryOut:
        donations, _ = self.donations.list(donor_id=identity.user_id, limit=100)
        items_given = sum(int(item.get("quantity", 0)) for item in donations)

        return DashboardSummaryOut(
            role="donor",
            generated_at=utc_now_iso(),
            metrics={
                "totalDonations": len(donations),
                "itemsGiven": items_given,
                "deliveredDonations": sum(
                    1 for item in donations if item.get("status") == "delivered"
                ),
                "inProgressDonations": sum(
                    1
                    for item in donations
                    if item.get("status") in ("pending", "collected", "in_transit")
                ),
            },
            recent_donations=[to_donation(item) for item in donations[:5]],
        )

    def _shelter_summary(self, identity: Identity) -> DashboardSummaryOut:
        shelter_id = identity.require_shelter()
        shelter = self.shelters.get(shelter_id)
        requests, _ = self.requests.list(shelter_id=shelter_id, limit=100)
        deliveries, _ = self.deliveries.list(shelter_id=shelter_id, limit=100)

        critical = sorted(
            [item for item in requests if item.get("status") in ("pending", "approved")],
            key=lambda item: URGENCY_ORDER.get(str(item.get("urgency")), 9),
        )

        return DashboardSummaryOut(
            role="shelter",
            generated_at=utc_now_iso(),
            metrics={
                "openRequests": sum(
                    1 for item in requests if item.get("status") == "pending"
                ),
                "approvedAllocations": sum(
                    1 for item in requests if item.get("status") == "approved"
                ),
                "incomingDeliveries": sum(
                    1
                    for item in deliveries
                    if item.get("status") in ("scheduled", "in_transit")
                ),
                "itemsOnHand": int(shelter.get("itemsOnHand", 0)),
                "residentsTonight": int(shelter.get("occupants", 0)),
            },
            critical_requests=[to_request(item) for item in critical[:4]],
            recent_deliveries=[to_delivery(item) for item in deliveries[:5]],
        )

    def _volunteer_summary(self, identity: Identity) -> DashboardSummaryOut:
        tasks = self.tasks.list_for_volunteer(identity.user_id, limit=100)
        deliveries, _ = self.deliveries.list(volunteer_id=identity.user_id, limit=100)

        return DashboardSummaryOut(
            role="volunteer",
            generated_at=utc_now_iso(),
            metrics={
                "availableTasks": sum(
                    1 for item in tasks if item.get("status") == "available"
                ),
                "claimedTasks": sum(
                    1
                    for item in tasks
                    if item.get("claimedBy") == identity.user_id
                    and item.get("status") != "delivered"
                ),
                "completedDeliveries": sum(
                    1 for item in deliveries if item.get("status") == "delivered"
                ),
            },
            recent_deliveries=[to_delivery(item) for item in deliveries[:5]],
        )
