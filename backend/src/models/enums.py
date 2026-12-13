"""Shared enums. Values match the frontend TypeScript unions exactly."""

from __future__ import annotations

from enum import Enum


class Role(str, Enum):
    ADMIN = "admin"
    DONOR = "donor"
    VOLUNTEER = "volunteer"
    SHELTER = "shelter"


class ItemCategory(str, Enum):
    BLANKET = "blanket"
    JACKET = "jacket"
    SWEATER = "sweater"


class Condition(str, Enum):
    NEW = "new"
    GENTLY_USED = "gently_used"


class DonationStatus(str, Enum):
    PENDING = "pending"
    COLLECTED = "collected"
    IN_TRANSIT = "in_transit"
    DELIVERED = "delivered"
    CANCELLED = "cancelled"


class Urgency(str, Enum):
    LOW = "low"
    MEDIUM = "medium"
    HIGH = "high"
    CRITICAL = "critical"


class RequestStatus(str, Enum):
    PENDING = "pending"
    APPROVED = "approved"
    FULFILLED = "fulfilled"
    REJECTED = "rejected"


class TaskStatus(str, Enum):
    AVAILABLE = "available"
    CLAIMED = "claimed"
    PICKED_UP = "picked_up"
    DELIVERED = "delivered"


class DeliveryStatus(str, Enum):
    SCHEDULED = "scheduled"
    IN_TRANSIT = "in_transit"
    DELIVERED = "delivered"
    DELAYED = "delayed"


URGENCY_ORDER: dict[str, int] = {
    Urgency.CRITICAL.value: 0,
    Urgency.HIGH.value: 1,
    Urgency.MEDIUM.value: 2,
    Urgency.LOW.value: 3,
}
