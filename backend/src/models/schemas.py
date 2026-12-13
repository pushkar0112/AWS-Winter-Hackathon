"""Pydantic request and response models.

Field names are snake_case in Python and camelCase on the wire, so the API
payloads match the frontend TypeScript interfaces.
"""

from __future__ import annotations

from datetime import date
from typing import Annotated, Literal

from pydantic import (
    BaseModel,
    ConfigDict,
    Field,
    StringConstraints,
    field_validator,
)
from pydantic.alias_generators import to_camel

from models.enums import (
    Condition,
    DeliveryStatus,
    DonationStatus,
    ItemCategory,
    RequestStatus,
    TaskStatus,
    Urgency,
)

ShortText = Annotated[str, StringConstraints(strip_whitespace=True, max_length=500)]
NameText = Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=120)]
Identifier = Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=64)]
PhotoName = Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=200)]
UploadKey = Annotated[str, StringConstraints(strip_whitespace=True, min_length=10, max_length=300)]
ISODate = Annotated[str, StringConstraints(pattern=r"^\d{4}-\d{2}-\d{2}$")]


class ApiModel(BaseModel):
    model_config = ConfigDict(alias_generator=to_camel, populate_by_name=True)


class InputModel(ApiModel):
    model_config = ConfigDict(
        alias_generator=to_camel,
        populate_by_name=True,
        extra="forbid",
        str_strip_whitespace=True,
    )


# ---------------------------------------------------------------------------
# Donations
# ---------------------------------------------------------------------------


class DonationCreate(InputModel):
    category: ItemCategory
    quantity: int = Field(ge=1, le=500)
    condition: Condition
    collection_center_id: Identifier
    notes: ShortText = ""


class DonationStatusUpdate(InputModel):
    status: DonationStatus


class DonationOut(ApiModel):
    id: str
    donor_id: str
    donor_name: str
    category: ItemCategory
    quantity: int
    condition: Condition
    status: DonationStatus
    collection_center: str
    shelter_name: str | None = None
    created_at: str
    photo_count: int = 0
    photo_keys: list[str] = Field(default_factory=list)
    notes: str = ""


# ---------------------------------------------------------------------------
# Donation image uploads
# ---------------------------------------------------------------------------


class UploadFileInfo(InputModel):
    file_name: PhotoName
    content_type: PhotoName
    size: int = Field(ge=1, le=10 * 1024 * 1024)


class UploadRequest(InputModel):
    donation_id: Identifier
    files: list[UploadFileInfo] = Field(min_length=1, max_length=4)


class UploadTarget(ApiModel):
    key: str
    upload_url: str
    expires_in: int
    headers: dict[str, str] = Field(default_factory=dict)


class UploadUrlsOut(ApiModel):
    donation_id: str
    uploads: list[UploadTarget]


class UploadConfirmRequest(InputModel):
    keys: list[UploadKey] = Field(min_length=1, max_length=4)


class DonationImage(ApiModel):
    key: str
    url: str | None = None


class DonationImagesOut(ApiModel):
    donation_id: str
    images: list[DonationImage]
    missing: list[str] = Field(default_factory=list)


class CollectionCenterOut(ApiModel):
    id: str
    name: str
    city: str
    address: str
    hours: str
    contact: str
    distance_km: float


# ---------------------------------------------------------------------------
# Shelters
# ---------------------------------------------------------------------------


class ShelterOut(ApiModel):
    id: str
    name: str
    city: str
    address: str
    capacity: int
    occupants: int
    priority: Urgency
    contact_name: str
    contact_phone: str
    items_on_hand: int
    open_requests: int


class ShelterUpdate(InputModel):
    occupants: int | None = Field(default=None, ge=0, le=1000)
    items_on_hand: int | None = Field(default=None, ge=0, le=100000)
    priority: Urgency | None = None


# ---------------------------------------------------------------------------
# Shelter requests
# ---------------------------------------------------------------------------


class ShelterRequestCreate(InputModel):
    category: ItemCategory
    quantity: int = Field(ge=1, le=1000)
    urgency: Urgency
    needed_by: ISODate
    notes: ShortText = ""

    @field_validator("needed_by")
    @classmethod
    def validate_calendar_date(cls, value: str) -> str:
        date.fromisoformat(value)
        return value


class ShelterRequestOut(ApiModel):
    id: str
    shelter_id: str
    shelter_name: str
    category: ItemCategory
    quantity: int
    urgency: Urgency
    status: RequestStatus
    created_at: str
    needed_by: str
    notes: str = ""


class RequestDecisionOut(ApiModel):
    request: ShelterRequestOut
    inventory_center: str | None = None
    reserved_quantity: int = 0


# ---------------------------------------------------------------------------
# Inventory
# ---------------------------------------------------------------------------


class InventoryRowOut(ApiModel):
    id: str
    category: ItemCategory
    center: str
    available: int
    reserved: int
    distributed: int


class InventorySummaryOut(ApiModel):
    available: int
    reserved: int
    distributed: int
    by_category: dict[str, dict[str, int]]
    low_stock_rows: list[InventoryRowOut]


# ---------------------------------------------------------------------------
# Volunteer tasks
# ---------------------------------------------------------------------------


class TaskOut(ApiModel):
    id: str
    title: str
    category: ItemCategory
    quantity: int
    pickup_center: str
    pickup_address: str
    shelter_name: str
    shelter_address: str
    window: str
    distance_km: float
    status: TaskStatus
    claimed_by: str | None = None
    priority: Urgency


class TaskStatusUpdate(InputModel):
    status: Literal["picked_up", "delivered"]


# ---------------------------------------------------------------------------
# Deliveries
# ---------------------------------------------------------------------------


class DeliveryOut(ApiModel):
    id: str
    reference: str
    shelter_name: str
    volunteer_name: str
    items: str
    status: DeliveryStatus
    scheduled_for: str
    completed_at: str | None = None


# ---------------------------------------------------------------------------
# Volunteers (admin roster)
# ---------------------------------------------------------------------------


class VolunteerOut(ApiModel):
    id: str
    name: str
    city: str
    status: Literal["active", "on_delivery", "offline"]
    completed_deliveries: int
    active_tasks: int
    joined_at: str


# ---------------------------------------------------------------------------
# Dashboard
# ---------------------------------------------------------------------------


class DashboardSummaryOut(ApiModel):
    role: str
    generated_at: str
    metrics: dict[str, int]
    recent_donations: list[DonationOut] = Field(default_factory=list)
    critical_requests: list[ShelterRequestOut] = Field(default_factory=list)
    recent_deliveries: list[DeliveryOut] = Field(default_factory=list)
