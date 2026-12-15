"""DynamoDB item to API model mapping.

Keeps storage field names out of handlers and gives one place to evolve the
contract when the data model changes.
"""

from __future__ import annotations

from typing import Any, Mapping

from models.schemas import (
    CollectionCenterOut,
    DeliveryOut,
    DonationOut,
    InventoryRowOut,
    ShelterOut,
    ShelterRequestOut,
    TaskOut,
    VolunteerOut,
)


def to_donation(item: Mapping[str, Any]) -> DonationOut:
    photo_keys = item.get("photoKeys") or []
    return DonationOut(
        id=str(item["donationId"]),
        donor_id=str(item.get("donorId", "")),
        donor_name=str(item.get("donorName", "")),
        category=item.get("category", "blanket"),
        quantity=int(item.get("quantity", 0)),
        condition=item.get("condition", "new"),
        status=item.get("status", "pending"),
        collection_center=str(item.get("collectionCenter", "")),
        shelter_name=item.get("shelterName"),
        created_at=str(item.get("createdAt", "")),
        photo_count=int(item.get("photoCount", len(photo_keys))),
        photo_keys=[str(key) for key in photo_keys],
        notes=str(item.get("notes", "")),
        received_quantity=int(item.get("receivedQuantity", 0)),
        verified_quantity=int(item.get("verifiedQuantity", 0)),
        verified_by=item.get("verifiedBy"),
        verified_at=item.get("verifiedAt"),
        inventory_added=bool(item.get("inventoryAdded", False)),
    )


def to_center(item: Mapping[str, Any]) -> CollectionCenterOut:
    return CollectionCenterOut(
        id=str(item["centerId"]),
        name=str(item.get("name", "")),
        city=str(item.get("city", "")),
        address=str(item.get("address", "")),
        hours=str(item.get("hours", "")),
        contact=str(item.get("contact", "")),
        distance_km=float(item.get("distanceKm", 0)),
    )


def to_shelter(item: Mapping[str, Any]) -> ShelterOut:
    return ShelterOut(
        id=str(item["shelterId"]),
        name=str(item.get("name", "")),
        city=str(item.get("city", "")),
        address=str(item.get("address", "")),
        capacity=int(item.get("capacity", 0)),
        occupants=int(item.get("occupants", 0)),
        priority=item.get("priority", "medium"),
        contact_name=str(item.get("contactName", "")),
        contact_phone=str(item.get("contactPhone", "")),
        items_on_hand=int(item.get("itemsOnHand", 0)),
        open_requests=int(item.get("openRequests", 0)),
    )


def to_request(item: Mapping[str, Any]) -> ShelterRequestOut:
    return ShelterRequestOut(
        id=str(item["requestId"]),
        shelter_id=str(item.get("shelterId", "")),
        shelter_name=str(item.get("shelterName", "")),
        category=item.get("category", "blanket"),
        quantity=int(item.get("quantity", 0)),
        urgency=item.get("urgency", "medium"),
        status=item.get("status", "pending"),
        created_at=str(item.get("createdAt", "")),
        needed_by=str(item.get("neededBy", "")),
        notes=str(item.get("notes", "")),
    )


def to_inventory_row(item: Mapping[str, Any]) -> InventoryRowOut:
    center_id = str(item.get("centerId", ""))
    category = str(item.get("category", "blanket"))
    return InventoryRowOut(
        id=f"{center_id}#{category}",
        category=category,
        center=str(item.get("center", center_id)),
        available=int(item.get("available", 0)),
        reserved=int(item.get("reserved", 0)),
        distributed=int(item.get("distributed", 0)),
    )


def to_task(item: Mapping[str, Any]) -> TaskOut:
    claimed_by = item.get("claimedBy")
    return TaskOut(
        id=str(item["taskId"]),
        title=str(item.get("title", "")),
        category=item.get("category", "blanket"),
        quantity=int(item.get("quantity", 0)),
        pickup_center=str(item.get("pickupCenter", "")),
        pickup_address=str(item.get("pickupAddress", "")),
        shelter_name=str(item.get("shelterName", "")),
        shelter_address=str(item.get("shelterAddress", "")),
        window=str(item.get("window", "")),
        distance_km=float(item.get("distanceKm", 0)),
        status=item.get("status", "available"),
        claimed_by=str(claimed_by) if claimed_by else None,
        priority=item.get("priority", "medium"),
    )


def to_delivery(item: Mapping[str, Any]) -> DeliveryOut:
    completed_at = item.get("completedAt")
    return DeliveryOut(
        id=str(item["deliveryId"]),
        reference=str(item.get("reference", "")),
        shelter_name=str(item.get("shelterName", "")),
        volunteer_name=str(item.get("volunteerName", "")),
        items=str(item.get("items", "")),
        status=item.get("status", "scheduled"),
        scheduled_for=str(item.get("scheduledFor", "")),
        completed_at=str(completed_at) if completed_at else None,
    )


def to_volunteer(item: Mapping[str, Any]) -> VolunteerOut:
    return VolunteerOut(
        id=str(item["volunteerId"]),
        name=str(item.get("name", "")),
        city=str(item.get("city", "")),
        status=item.get("status", "active"),
        completed_deliveries=int(item.get("completedDeliveries", 0)),
        active_tasks=int(item.get("activeTasks", 0)),
        joined_at=str(item.get("joinedAt", "")),
    )
