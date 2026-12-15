"""Pydantic request and response models.

Field names are snake_case in Python and camelCase on the wire, so the API
payloads match the frontend TypeScript interfaces.
"""

from __future__ import annotations

from datetime import date
from typing import Annotated, Any, Literal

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
    RecommendationStatus,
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
    received_quantity: int = 0
    verified_quantity: int = 0
    verified_by: str | None = None
    verified_at: str | None = None
    inventory_added: bool = False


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


# ---------------------------------------------------------------------------
# Allocation recommendations
# ---------------------------------------------------------------------------


class ScoringFactorOut(ApiModel):
    name: str
    raw_score: float = Field(ge=0, le=1)
    weight: float = Field(ge=0, le=1)
    contribution: float = Field(ge=0, le=1)
    available: bool = True
    note: str = ""


class ScoringBreakdownOut(ApiModel):
    priority_score: float = Field(ge=0, le=100)
    factors: list[ScoringFactorOut] = Field(default_factory=list)
    effective_weights: dict[str, float] = Field(default_factory=dict)
    omitted_factors: list[str] = Field(default_factory=list)
    normalization: str = ""


class AllocationRecommendationOut(ApiModel):
    id: str
    request_id: str
    shelter_id: str
    shelter_name: str
    category: ItemCategory
    requested_quantity: int
    recommended_quantity: int
    approved_quantity: int | None = None
    priority_score: float = Field(ge=0, le=100)
    priority_category: str
    available_inventory: int = Field(ge=0)
    unfulfilled_quantity: int = Field(ge=0)
    inventory_center: str
    inventory_center_id: str
    distance_km: float = 0
    eta_hours: float = 0
    urgency: Urgency
    scoring_breakdown: ScoringBreakdownOut
    explanation: str
    reasons: list[str] = Field(default_factory=list)
    warnings: list[str] = Field(default_factory=list)
    missing_information: list[str] = Field(default_factory=list)
    created_at: str
    status: RecommendationStatus


class AllocationGenerateOut(ApiModel):
    recommendations: list[AllocationRecommendationOut]
    generated_count: int
    skipped_requests: list[str] = Field(default_factory=list)


class AllocationDecisionInput(InputModel):
    quantity: int | None = Field(default=None, ge=1)
    reason: str | None = None


# ---------------------------------------------------------------------------
# Analytics
# ---------------------------------------------------------------------------


class AnalyticsRangeOut(ApiModel):
    preset: str
    start: str
    end: str


class TimeSeriesPointOut(ApiModel):
    date: str
    donations: int = 0
    donation_quantity: int = 0
    deliveries: int = 0
    requests: int = 0


class CategoryBreakdownOut(ApiModel):
    category: str
    quantity: int


class InventoryBreakdownOut(ApiModel):
    center: str
    category: str
    available: int
    reserved: int
    distributed: int


class ShelterRankingOut(ApiModel):
    shelter_id: str
    name: str
    fulfilled_requests: int
    delivered_quantity: int


class UrgencyCountOut(ApiModel):
    urgency: str
    count: int


class GeoPointOut(ApiModel):
    id: str
    name: str
    kind: str
    latitude: float
    longitude: float
    value: int = 0


class DeliveryPerformanceOut(ApiModel):
    total: int = 0
    delivered: int = 0
    delayed: int = 0
    scheduled: int = 0
    in_transit: int = 0
    success_rate: float = 0.0
    average_completion_days: float = 0.0


class AnalyticsReportOut(ApiModel):
    role: str
    generated_at: str
    range: AnalyticsRangeOut
    metrics: dict[str, Any] = Field(default_factory=dict)
    donations_over_time: list[TimeSeriesPointOut] = Field(default_factory=list)
    donations_by_category: list[CategoryBreakdownOut] = Field(default_factory=list)
    request_status_counts: dict[str, int] = Field(default_factory=dict)
    inventory_breakdown: list[InventoryBreakdownOut] = Field(default_factory=list)
    shelter_rankings: list[ShelterRankingOut] = Field(default_factory=list)
    delivery_performance: DeliveryPerformanceOut = Field(default_factory=DeliveryPerformanceOut)
    urgency_distribution: list[UrgencyCountOut] = Field(default_factory=list)
    geographic: list[GeoPointOut] = Field(default_factory=list)
    geographic_available: bool = False
