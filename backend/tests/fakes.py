"""In-memory repositories with the same method names as the real ones."""

from __future__ import annotations

from typing import Any

from common.errors import Conflict, InventoryShortfall, NotFound, RequestNotPending

DONATION = {
    "donationId": "DON-1",
    "donorId": "donor-1",
    "donorName": "Donor One",
    "category": "blanket",
    "quantity": 10,
    "condition": "new",
    "status": "pending",
    "collectionCenter": "North Depot",
    "collectionCenterId": "center-1",
    "shelterName": None,
    "createdAt": "2026-12-01",
    "photoCount": 0,
    "photoKeys": [],
    "notes": "",
}

SHELTER = {
    "shelterId": "shelter-01",
    "name": "Cedar House",
    "city": "Boston",
    "address": "1 Cedar St",
    "capacity": 80,
    "occupants": 60,
    "priority": "high",
    "contactName": "Ada",
    "contactPhone": "555-0100",
    "itemsOnHand": 120,
    "openRequests": 1,
}

REQUEST = {
    "requestId": "REQ-1",
    "shelterId": "shelter-01",
    "shelterName": "Cedar House",
    "category": "blanket",
    "quantity": 10,
    "urgency": "high",
    "status": "pending",
    "createdAt": "2026-12-01",
    "neededBy": "2026-12-20",
    "notes": "",
}

TASK = {
    "taskId": "TSK-1",
    "title": "Deliver blankets",
    "category": "blanket",
    "quantity": 10,
    "pickupCenter": "North Depot",
    "pickupAddress": "2 North Rd",
    "shelterName": "Cedar House",
    "shelterAddress": "1 Cedar St",
    "window": "09:00 - 12:00",
    "distanceKm": 3.4,
    "status": "available",
    "priority": "high",
}


class FakeDonationRepository:
    def __init__(self, items: list[dict[str, Any]] | None = None) -> None:
        self.items = {item["donationId"]: dict(item) for item in items or [DONATION]}

    def list(self, *, donor_id=None, status=None, limit=50, cursor=None):
        items = list(self.items.values())
        if donor_id:
            items = [item for item in items if item["donorId"] == donor_id]
        if status:
            items = [item for item in items if item["status"] == status]
        return items[:limit], None

    def get(self, donation_id: str) -> dict[str, Any]:
        if donation_id not in self.items:
            raise NotFound("Donation not found.")
        return dict(self.items[donation_id])

    def create(self, item: dict[str, Any]) -> dict[str, Any]:
        self.items[item["donationId"]] = dict(item)
        return dict(item)

    def update_status(self, donation_id: str, status: str, updated_at: str) -> dict[str, Any]:
        item = self.get(donation_id)
        item["status"] = status
        self.items[donation_id] = item
        return dict(item)

    def update_photos(
        self, donation_id, donor_id, keys, photo_count, updated_at
    ) -> dict[str, Any]:
        item = self.get(donation_id)
        if item.get("donorId") != donor_id:
            raise NotFound("Donation not found.")
        item.update({"photoKeys": list(keys), "photoCount": photo_count})
        self.items[donation_id] = item
        return dict(item)


class FakeS3Repository:
    """Stands in for S3. Objects are metadata only; no bytes are stored."""

    def __init__(self, bucket: str = "test-images", expiry_seconds: int = 300) -> None:
        self.bucket = bucket
        self.expiry_seconds = expiry_seconds
        self.objects: dict[str, dict[str, Any]] = {}
        self.put_requests: list[tuple[str, str]] = []
        self.get_requests: list[str] = []

    def presign_put(self, key: str, content_type: str) -> str:
        self.put_requests.append((key, content_type))
        return f"https://images.test/{key}?X-Amz-Expires={self.expiry_seconds}"

    def presign_get(self, key: str) -> str:
        self.get_requests.append(key)
        return f"https://images.test/{key}?X-Amz-Signature=read"

    def head(self, key: str) -> dict[str, Any] | None:
        return self.objects.get(key)

    def put(
        self, key: str, content_type: str = "image/jpeg", size: int = 1024
    ) -> None:
        self.objects[key] = {"ContentType": content_type, "ContentLength": size}

    def delete(self, key: str) -> None:
        self.objects.pop(key, None)


class FakeCenterRepository:
    def __init__(self) -> None:
        self.centers = {
            "center-1": {
                "centerId": "center-1",
                "name": "North Depot",
                "city": "Boston",
                "address": "2 North Rd",
                "hours": "09:00 - 17:00",
                "contact": "555-0111",
                "distanceKm": 2.5,
            }
        }

    def list(self):
        return list(self.centers.values())

    def get(self, center_id: str) -> dict[str, Any]:
        if center_id not in self.centers:
            raise NotFound("Collection center not found.")
        return dict(self.centers[center_id])


class FakeShelterRepository:
    def __init__(self) -> None:
        self.shelters = {"shelter-01": dict(SHELTER)}
        self.adjustments: list[tuple[str, int]] = []

    def list(self, limit: int = 100):
        return list(self.shelters.values())

    def get(self, shelter_id: str) -> dict[str, Any]:
        if shelter_id not in self.shelters:
            raise NotFound("Shelter not found.")
        return dict(self.shelters[shelter_id])

    def adjust_open_requests(self, shelter_id: str, delta: int) -> None:
        self.adjustments.append((shelter_id, delta))


class FakeInventoryRepository:
    def __init__(self, available: int = 50) -> None:
        self.rows = {
            ("center-1", "blanket"): {
                "centerId": "center-1",
                "center": "North Depot",
                "category": "blanket",
                "available": available,
                "reserved": 0,
                "distributed": 0,
            }
        }

    def list_all(self, limit: int = 200):
        return [dict(row) for row in self.rows.values()]

    def reserve(self, center_id, category, quantity, updated_at):
        row = self.rows[(center_id, category)]
        if row["available"] < quantity:
            raise InventoryShortfall()
        row["available"] -= quantity
        row["reserved"] += quantity
        return dict(row)

    def mark_distributed(self, center_id, category, quantity, updated_at):
        row = self.rows[(center_id, category)]
        if row["reserved"] < quantity:
            raise NotFound("The matching inventory reservation was not found.")
        row["reserved"] -= quantity
        row["distributed"] += quantity
        return dict(row)

    def release_reservation(self, center_id, category, quantity, updated_at):
        row = self.rows[(center_id, category)]
        if row["reserved"] < quantity:
            raise NotFound("The matching inventory reservation was not found.")
        row["reserved"] -= quantity
        row["available"] += quantity
        return dict(row)

    def add_available(self, center_id, category, quantity, updated_at):
        key = (center_id, category)
        if key not in self.rows:
            self.rows[key] = {
                "centerId": center_id,
                "center": center_id,
                "category": category,
                "available": 0,
                "reserved": 0,
                "distributed": 0,
            }
        row = self.rows[key]
        row["available"] += quantity
        row["updatedAt"] = updated_at
        return dict(row)


class FakeRequestRepository:
    def __init__(self, items: list[dict[str, Any]] | None = None) -> None:
        self.items = {item["requestId"]: dict(item) for item in items or [REQUEST]}
        self.reservations: list[dict[str, Any]] = []
        self.inventory = None

    def list(self, *, shelter_id=None, status=None, limit=50, cursor=None):
        items = list(self.items.values())
        if shelter_id:
            items = [item for item in items if item["shelterId"] == shelter_id]
        if status:
            items = [item for item in items if item["status"] == status]
        return items[:limit], None

    def get(self, request_id: str) -> dict[str, Any]:
        if request_id not in self.items:
            raise NotFound("Request not found.")
        return dict(self.items[request_id])

    def create(self, item: dict[str, Any]) -> dict[str, Any]:
        self.items[item["requestId"]] = dict(item)
        return dict(item)

    def approve_with_reservation(
        self, *, request_id, center_id, center_name, category, quantity, updated_at
    ) -> None:
        item = self.items.get(request_id)
        if not item or item["status"] != "pending":
            raise RequestNotPending()
        self.items[request_id].update(
            {
                "status": "approved",
                "allocatedCenterId": center_id,
                "allocatedCenter": center_name,
                "approvedAt": updated_at,
            }
        )
        if self.inventory is not None:
            row = self.inventory.rows.get((center_id, category))
            if row is not None and row.get("available", 0) >= quantity:
                row["available"] -= quantity
                row["reserved"] += quantity
        self.reservations.append(
            {
                "requestId": request_id,
                "centerId": center_id,
                "category": category,
                "quantity": quantity,
            }
        )

    def transition(self, request_id, *, from_status, to_status, updated_at):
        item = self.items.get(request_id)
        if not item or item["status"] != from_status:
            raise RequestNotPending()
        item["status"] = to_status
        self.items[request_id] = item
        return dict(item)

    def fulfill_with_distribution(self, *, request_id, center_id, category, quantity, updated_at):
        item = self.items.get(request_id)
        if not item or item["status"] != "approved":
            raise RequestNotPending()
        # delegate inventory
        if self.inventory is not None:
            row = self.inventory.rows.get((center_id, category))
            if row is None or row.get("reserved", 0) < quantity:
                from common.errors import NotFound

                raise NotFound("The matching inventory reservation was not found.")
            row["reserved"] -= quantity
            row["distributed"] += quantity
        item["status"] = "fulfilled"
        item["updatedAt"] = updated_at
        self.items[request_id] = item


class FakeTaskRepository:
    def __init__(self, items: list[dict[str, Any]] | None = None) -> None:
        self.items = {item["taskId"]: dict(item) for item in items or [TASK]}

    def list(self, limit=50, cursor=None, status=None):
        return list(self.items.values())[:limit], None

    def list_for_volunteer(self, volunteer_id, *, limit=50):
        return [
            item
            for item in self.items.values()
            if item.get("status") == "available" or item.get("claimedBy") == volunteer_id
        ]

    def get(self, task_id: str) -> dict[str, Any]:
        if task_id not in self.items:
            raise NotFound("Task not found.")
        return dict(self.items[task_id])

    def require(self, task_id: str) -> dict[str, Any]:
        return self.get(task_id)

    def claim(self, task_id: str, volunteer_id: str, updated_at: str) -> dict[str, Any]:
        item = self.items[task_id]
        if item.get("status") != "available" or item.get("claimedBy"):
            raise Conflict("Another volunteer already claimed this task.")
        item.update({"status": "claimed", "claimedBy": volunteer_id})
        return dict(item)

    def transition(self, task_id, *, volunteer_id, from_status, to_status, updated_at):
        item = self.items[task_id]
        if item.get("claimedBy") != volunteer_id or item.get("status") != from_status:
            raise Conflict("This task is not assigned to you in the state this action needs.")
        item["status"] = to_status
        return dict(item)

    def cancel(self, task_id, volunteer_id, updated_at):
        item = self.items[task_id]
        if volunteer_id and item.get("claimedBy") not in (None, volunteer_id):
            raise Conflict("This task is not assigned to you.")
        if item.get("status") in ("delivered", "cancelled"):
            raise Conflict("This task is already closed.")
        item["status"] = "cancelled"
        item["updatedAt"] = updated_at
        self.items[task_id] = item
        return dict(item)


class FakeDeliveryRepository:
    def __init__(self) -> None:
        self.items: dict[str, dict[str, Any]] = {}

    def list(self, *, limit=50, cursor=None, shelter_id=None, volunteer_id=None, status=None):
        items = list(self.items.values())
        if shelter_id:
            items = [item for item in items if item.get("shelterId") == shelter_id]
        if volunteer_id:
            items = [item for item in items if item.get("volunteerId") == volunteer_id]
        if status:
            items = [item for item in items if item.get("status") == status]
        return items[:limit], None

    def create(self, item: dict[str, Any]) -> dict[str, Any]:
        self.items[item["deliveryId"]] = dict(item)
        return dict(item)

    def get(self, delivery_id: str) -> dict[str, Any]:
        if delivery_id not in self.items:
            raise NotFound("Delivery not found.")
        return dict(self.items[delivery_id])

    def confirm(self, delivery_id: str, completed_at: str) -> dict[str, Any]:
        item = self.get(delivery_id)
        if item.get("status") == "delivered":
            return item
        if item.get("status") not in ("scheduled", "in_transit"):
            raise Conflict("This delivery is already closed or not ready to confirm.")
        item.update({"status": "delivered", "completedAt": completed_at})
        self.items[delivery_id] = item
        return dict(item)

    def delay(self, delivery_id, scheduled_for, updated_at, reason=None):
        item = self.get(delivery_id)
        item.update({"status": "delayed", "scheduledFor": scheduled_for, "delayReason": reason or ""})
        self.items[delivery_id] = item
        return dict(item)

    def cancel(self, delivery_id, updated_at):
        item = self.get(delivery_id)
        if item.get("status") == "delivered":
            raise Conflict("This delivery cannot be cancelled.")
        item.update({"status": "cancelled"})
        self.items[delivery_id] = item
        return dict(item)


class FakeRecommendationRepository:
    def __init__(
        self,
        items: list[dict[str, Any]] | None = None,
        inventory: "FakeInventoryRepository | None" = None,
        requests: "FakeRequestRepository | None" = None,
    ) -> None:
        self.items = {
            item["recommendationId"]: dict(item)
            for item in (items or [])
        }
        self.inventory = inventory
        self.requests = requests
        self.approvals: list[dict[str, Any]] = []

    def list(self, *, status=None, shelter_id=None, limit=500, cursor=None):
        items = list(self.items.values())
        if status:
            items = [item for item in items if item.get("status") == status]
        if shelter_id:
            items = [item for item in items if item.get("shelterId") == shelter_id]
        items.sort(key=lambda item: float(item.get("priorityScore", 0)), reverse=True)
        return items[:limit], None

    def get(self, recommendation_id: str) -> dict[str, Any]:
        if recommendation_id not in self.items:
            from common.errors import NotFound

            raise NotFound("Recommendation not found.")
        return dict(self.items[recommendation_id])

    def create(self, item: dict[str, Any]) -> dict[str, Any]:
        self.items[item["recommendationId"]] = dict(item)
        return dict(item)

    def pending_for_request(self, request_id: str) -> list[dict[str, Any]]:
        return [
            dict(item)
            for item in self.items.values()
            if item.get("requestId") == request_id and item.get("status") == "pending"
        ]

    def approve_with_reservation(
        self, *, recommendation_id, request_id, center_id, center_name, category, quantity, updated_at
    ) -> None:
        from common.errors import InventoryShortfall, RecommendationNotPending, RequestNotPending

        rec = self.items.get(recommendation_id)
        if not rec or rec.get("status") != "pending":
            raise RecommendationNotPending()
        request = self.requests.items.get(request_id) if self.requests else None
        if not request or request.get("status") != "pending":
            raise RequestNotPending()
        if self.inventory is not None:
            row = self.inventory.rows.get((center_id, category))
            if row is None or row.get("available", 0) < quantity:
                raise InventoryShortfall()
            row["available"] -= quantity
            row["reserved"] += quantity

        rec.update(
            {
                "status": "approved",
                "approvedQuantity": quantity,
                "approvedCenterId": center_id,
                "approvedCenter": center_name,
                "approvedAt": updated_at,
            }
        )
        self.items[recommendation_id] = rec
        if self.requests is not None:
            request.update(
                {
                    "status": "approved",
                    "allocatedQuantity": request.get("allocatedQuantity", 0) + quantity,
                    "allocatedCenterId": center_id,
                    "allocatedCenter": center_name,
                    "approvedAt": updated_at,
                }
            )
            self.requests.items[request_id] = request
        self.approvals.append(
            {
                "recommendationId": recommendation_id,
                "requestId": request_id,
                "centerId": center_id,
                "category": category,
                "quantity": quantity,
            }
        )

    def reject(self, recommendation_id: str, reason: str, updated_at: str) -> dict[str, Any]:
        from common.errors import RecommendationNotPending

        rec = self.items.get(recommendation_id)
        if not rec or rec.get("status") != "pending":
            raise RecommendationNotPending()
        rec.update(
            {
                "status": "rejected",
                "rejectionReason": reason,
                "rejectedAt": updated_at,
            }
        )
        self.items[recommendation_id] = rec
        return dict(rec)


class FakeNotificationRepository:
    def __init__(self) -> None:
        self.items: dict[str, dict[str, Any]] = {}
        self.idempotency: set[str] = set()

    def list_for_recipient(self, recipient_id, *, unread_only=False, limit=50, cursor=None):
        items = [dict(v) for v in self.items.values() if v.get("recipientId") == recipient_id]
        if unread_only:
            items = [item for item in items if not item.get("read")]
        items.sort(key=lambda item: str(item.get("createdAt", "")), reverse=True)
        return items[:limit], None

    def get(self, notification_id: str) -> dict[str, Any]:
        if notification_id not in self.items:
            from common.errors import NotFound

            raise NotFound("Notification not found.")
        return dict(self.items[notification_id])

    def create(self, item: dict[str, Any]) -> dict[str, Any]:
        if item.get("idempotencyKey") in self.idempotency:
            from common.errors import Conflict

            raise Conflict("Duplicate notification.")
        self.items[item["notificationId"]] = dict(item)
        self.idempotency.add(item["idempotencyKey"])
        return dict(item)

    def create_if_absent(self, item: dict[str, Any]) -> bool:
        try:
            self.create(item)
            return True
        except Exception:
            return False

    def mark_read(self, notification_id, recipient_id, read_at):
        item = self.get(notification_id)
        if item.get("recipientId") != recipient_id:
            from common.errors import NotFound

            raise NotFound("Notification not found.")
        item["read"] = True
        item["readAt"] = read_at
        self.items[notification_id] = item
        return dict(item)

    def mark_all_read(self, recipient_id, read_at):
        count = 0
        for nid, item in list(self.items.items()):
            if item.get("recipientId") == recipient_id and not item.get("read"):
                item["read"] = True
                item["readAt"] = read_at
                self.items[nid] = item
                count += 1
        return count

    def count_unread(self, recipient_id):
        return sum(1 for item in self.items.values() if item.get("recipientId") == recipient_id and not item.get("read"))


class FakeActivityRepository:
    def __init__(self) -> None:
        self.items: list[dict[str, Any]] = []
        self.idempotency: set[str] = set()

    def create(self, item: dict[str, Any]) -> dict[str, Any]:
        if item.get("idempotencyKey") in self.idempotency:
            from common.errors import Conflict

            raise Conflict("Duplicate activity.")
        self.items.append(dict(item))
        self.idempotency.add(item["idempotencyKey"])
        return dict(item)

    def list_for_user(self, *, role, user_id, shelter_id=None, limit=50, cursor=None):
        filtered = []
        for item in self.items:
            if role == "admin":
                filtered.append(item)
            elif role == "donor" and (item.get("donorId") == user_id or item.get("actorId") == user_id):
                filtered.append(item)
            elif role == "shelter" and (item.get("shelterId") == shelter_id or item.get("actorId") == user_id):
                filtered.append(item)
            elif role == "volunteer" and (item.get("volunteerId") == user_id or item.get("actorId") == user_id):
                filtered.append(item)
        filtered.sort(key=lambda x: str(x.get("createdAt", "")), reverse=True)
        offset = 0
        if isinstance(cursor, dict) and "offset" in cursor:
            try:
                offset = int(cursor["offset"])
            except (TypeError, ValueError):
                offset = 0
        page = [dict(x) for x in filtered[offset : offset + limit]]
        next_cursor = {"offset": offset + limit} if offset + limit < len(filtered) else None
        return page, next_cursor


class FakeNotificationPreferenceRepository:
    def __init__(self) -> None:
        self.items: dict[str, dict[str, Any]] = {}

    def get(self, user_id: str):
        return self.items.get(user_id)

    def save(self, user_id, categories, updated_at):
        item = {"userId": user_id, "categories": list(categories), "updatedAt": updated_at}
        self.items[user_id] = item
        return dict(item)
