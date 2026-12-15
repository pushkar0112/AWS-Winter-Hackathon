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
    SUBMITTED = "submitted"
    APPROVED = "approved"
    RECEIVED = "received"
    VERIFIED = "verified"
    INVENTORY_AVAILABLE = "inventory_available"
    COLLECTED = "collected"
    IN_TRANSIT = "in_transit"
    DELIVERED = "delivered"
    REJECTED = "rejected"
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
    CANCELLED = "cancelled"
    DELAYED = "delayed"


class DeliveryStatus(str, Enum):
    SCHEDULED = "scheduled"
    IN_TRANSIT = "in_transit"
    DELIVERED = "delivered"
    DELAYED = "delayed"
    CANCELLED = "cancelled"


class RecommendationStatus(str, Enum):
    PENDING = "pending"
    APPROVED = "approved"
    REJECTED = "rejected"


URGENCY_ORDER: dict[str, int] = {
    Urgency.CRITICAL.value: 0,
    Urgency.HIGH.value: 1,
    Urgency.MEDIUM.value: 2,
    Urgency.LOW.value: 3,
}