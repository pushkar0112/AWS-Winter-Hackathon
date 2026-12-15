"""Deterministic, explainable allocation engine.

The scoring and hard-constraint logic lives here and does not depend on the
explanation provider. The provider only turns the already computed result
into a human-readable explanation.
"""

from __future__ import annotations

from dataclasses import dataclass, field
from datetime import date, datetime
from typing import Any, Callable, Mapping

from common.clock import utc_now_iso
from common.errors import Forbidden
from common.ids import new_id
from models.enums import URGENCY_ORDER, Urgency
from models.schemas import (
    AllocationGenerateOut,
    AllocationRecommendationOut,
    ScoringBreakdownOut,
    ScoringFactorOut,
)
from repositories.recommendations import RecommendationRepository
from repositories.requests import RequestRepository
from repositories.shelters import ShelterRepository
from repositories.inventory import InventoryRepository
from services.ai_allocation import LocalExplanationProvider
from services.notification_service import NotificationService

WEIGHTS: dict[str, float] = {
    "urgency": 0.35,
    "supply_shortage": 0.25,
    "waiting_time": 0.15,
    "beneficiary_impact": 0.15,
    "geographic_feasibility": 0.10,
}

URGENCY_SCORES: dict[str, float] = {
    "critical": 1.0,
    "high": 0.75,
    "medium": 0.5,
    "low": 0.25,
}

PRIORITY_THRESHOLDS: list[tuple[float, str]] = [
    (85.0, "critical"),
    (70.0, "high"),
    (40.0, "medium"),
    (0.0, "low"),
]


def _as_int(value: Any, default: int = 0) -> int:
    if value is None:
        return default
    if isinstance(value, bool):
        return int(value)
    try:
        return int(value)
    except (TypeError, ValueError):
        try:
            return int(float(value))
        except (TypeError, ValueError):
            return default


def _as_float(value: Any, default: float = 0.0) -> float:
    if value is None:
        return default
    if isinstance(value, bool):
        return float(value)
    try:
        return float(value)
    except (TypeError, ValueError):
        return default


def _valid_coords(item: Mapping[str, Any]) -> tuple[float, float] | None:
    lat = item.get("latitude", item.get("lat"))
    lon = item.get("longitude", item.get("lon"))
    if lat is None or lon is None:
        return None
    try:
        lat_f = float(lat)
        lon_f = float(lon)
    except (TypeError, ValueError):
        return None
    if lat_f < -90 or lat_f > 90 or lon_f < -180 or lon_f > 180:
        return None
    return lat_f, lon_f


def _distance_km(a: tuple[float, float], b: tuple[float, float]) -> float:
    # Simple equirectangular approximation. Good enough for local ranking.
    import math

    lat1, lon1 = a
    lat2, lon2 = b
    radius = 6371.0
    dlat = math.radians(lat2 - lat1)
    dlon = math.radians(lon2 - lon1)
    mean_lat = math.radians((lat1 + lat2) / 2.0)
    x = dlon * math.cos(mean_lat)
    y = dlat
    return radius * math.hypot(x, y)


def _parse_date(value: Any) -> date | None:
    if not value:
        return None
    if isinstance(value, date):
        return value
    if isinstance(value, datetime):
        return value.date()
    try:
        return date.fromisoformat(str(value)[:10])
    except ValueError:
        return None


def _priority_category(score: float) -> str:
    for threshold, label in PRIORITY_THRESHOLDS:
        if score >= threshold:
            return label
    return "low"


@dataclass
class AllocationEngine:
    weights: dict[str, float] = field(default_factory=lambda: dict(WEIGHTS))
    reference_date: date | None = None

    def generate(
        self,
        requests: list[dict[str, Any]],
        shelters: list[dict[str, Any]],
        inventory: list[dict[str, Any]],
    ) -> tuple[list[dict[str, Any]], list[str]]:
        ref_date = self.reference_date or date.today()
        shelter_map = {str(item.get("shelterId")): item for item in shelters}

        pending_requests = [
            item for item in requests if str(item.get("status", "")).lower() == "pending"
        ]

        total_available_by_category: dict[str, int] = {}
        for row in inventory:
            category = str(row.get("category", ""))
            total_available_by_category[category] = (
                total_available_by_category.get(category, 0) + _as_int(row.get("available"))
            )

        ages: list[int | None] = []
        for request in pending_requests:
            created = _parse_date(request.get("createdAt"))
            ages.append((ref_date - created).days if created else None)
        valid_ages = [age for age in ages if age is not None]
        age_min = min(valid_ages) if valid_ages else 0
        age_max = max(valid_ages) if valid_ages else 0

        occupants_values = []
        for request in pending_requests:
            shelter = shelter_map.get(str(request.get("shelterId")))
            if shelter is not None and shelter.get("occupants") is not None:
                occupants_values.append(_as_int(shelter.get("occupants")))
        max_occupants = max(occupants_values) if occupants_values else 0

        candidates: list[dict[str, Any]] = []
        for index, request in enumerate(pending_requests):
            remaining = _as_int(request.get("quantity")) - _as_int(request.get("allocatedQuantity"))
            if remaining <= 0:
                continue

            category = str(request.get("category", ""))
            shelter = shelter_map.get(str(request.get("shelterId")))
            total_available = total_available_by_category.get(category, 0)

            # Supply shortage: how much of the available stock this request needs.
            if total_available <= 0:
                shortage_raw = 1.0
            else:
                shortage_raw = min(1.0, remaining / max(total_available, 1))

            urgency_raw = URGENCY_SCORES.get(str(request.get("urgency", "medium")).lower(), 0.5)

            age = ages[index]
            if age is None:
                waiting_raw = None
            else:
                if age_max > age_min:
                    waiting_raw = max(0.0, min(1.0, (age - age_min) / (age_max - age_min)))
                else:
                    waiting_raw = 0.5

            occupants = shelter.get("occupants") if shelter is not None else None
            if occupants is None:
                beneficiary_raw = None
            else:
                if max_occupants > 0:
                    beneficiary_raw = max(0.0, min(1.0, _as_int(occupants) / max_occupants))
                else:
                    beneficiary_raw = 0.5

            # Geographic factor uses the best (shortest) distance among centers
            # that actually hold stock for this category.
            shelter_coords = _valid_coords(shelter) if shelter is not None else None
            candidate_centers = [
                row for row in inventory
                if str(row.get("category", "")) == category
                and _as_int(row.get("available")) > 0
            ]
            best_distance: float | None = None
            if shelter_coords is not None and candidate_centers:
                distances: list[float] = []
                for row in candidate_centers:
                    center_coords = _valid_coords(row)
                    if center_coords is not None:
                        distances.append(_distance_km(shelter_coords, center_coords))
                if distances:
                    best_distance = min(distances)

            if best_distance is None:
                geo_raw = None
            else:
                geo_raw = max(0.0, min(1.0, 1.0 - (best_distance / 50.0)))

            factor_values: dict[str, float] = {
                "urgency": urgency_raw,
                "supply_shortage": shortage_raw,
            }
            if waiting_raw is not None:
                factor_values["waiting_time"] = waiting_raw
            if beneficiary_raw is not None:
                factor_values["beneficiary_impact"] = beneficiary_raw
            if geo_raw is not None:
                factor_values["geographic_feasibility"] = geo_raw

            available_weights = {name: self.weights[name] for name in factor_values}
            total_weight = sum(available_weights.values()) or 1.0
            effective_weights = {
                name: weight / total_weight for name, weight in available_weights.items()
            }
            score = sum(factor_values[name] * effective_weights[name] for name in factor_values) * 100.0
            omitted = [name for name in self.weights if name not in factor_values]

            candidates.append(
                {
                    "request": request,
                    "remaining": remaining,
                    "category": category,
                    "shelter": shelter,
                    "total_available": total_available,
                    "shortage_raw": shortage_raw,
                    "urgency_raw": urgency_raw,
                    "waiting_raw": waiting_raw,
                    "beneficiary_raw": beneficiary_raw,
                    "geo_raw": geo_raw,
                    "best_distance": best_distance,
                    "factor_values": factor_values,
                    "effective_weights": effective_weights,
                    "omitted": omitted,
                    "score": score,
                }
            )

        candidates.sort(
            key=lambda item: (
                -item["score"],
                -URGENCY_SCORES.get(str(item["request"].get("urgency", "medium")).lower(), 0.5),
                -_as_int(item["request"].get("quantity")),
            )
        )

        remaining_stock: dict[tuple[str, str], int] = {}
        for row in inventory:
            key = (str(row.get("centerId")), str(row.get("category", "")))
            remaining_stock[key] = remaining_stock.get(key, 0) + _as_int(row.get("available"))

        recommendations: list[dict[str, Any]] = []
        skipped: list[str] = []

        for candidate in candidates:
            request = candidate["request"]
            category = candidate["category"]
            remaining_qty = candidate["remaining"]

            # Choose the center with the most remaining stock for this category.
            best_key: tuple[str, str] | None = None
            best_available = 0
            for key, available in remaining_stock.items():
                if key[1] != category or available <= 0:
                    continue
                if available > best_available:
                    best_available = available
                    best_key = key

            if best_key is None or best_available <= 0:
                skipped.append(str(request.get("requestId")))
                continue

            center_id = best_key[0]
            center_row = next(
                (
                    row for row in inventory
                    if str(row.get("centerId")) == center_id
                    and str(row.get("category", "")) == category
                ),
                None,
            )
            center_name = str(
                (center_row or {}).get("center", center_id)
            )

            recommended_qty = min(remaining_qty, best_available)
            if recommended_qty <= 0:
                skipped.append(str(request.get("requestId")))
                continue

            remaining_stock[best_key] = best_available - recommended_qty
            unfulfilled_qty = remaining_qty - recommended_qty

            warnings: list[str] = []
            missing: list[str] = []
            if candidate["waiting_raw"] is None:
                missing.append("request creation date")
            if candidate["beneficiary_raw"] is None:
                missing.append("shelter occupancy data")
            if candidate["geo_raw"] is None:
                missing.append("geographic coordinates")
            if unfulfilled_qty > 0:
                warnings.append(
                    f"Only {recommended_qty} of {remaining_qty} requested units are available; "
                    f"{unfulfilled_qty} remain unfulfilled."
                )
            if total_available_by_category.get(category, 0) < remaining_qty:
                warnings.append("Demand exceeds the available inventory for this item type.")

            distance_km = candidate["best_distance"] if candidate["best_distance"] is not None else 0.0
            eta_hours = round(distance_km / 20.0, 1) if distance_km > 0 else 0.0

            reasons: list[str] = [
                f"Urgency is {str(request.get('urgency', 'medium')).lower()}.",
                f"Requested {remaining_qty} units against {total_available_by_category.get(category, 0)} available units.",
            ]
            if candidate["best_distance"] is not None:
                reasons.append(f"Shortest verified route is {round(distance_km, 1)} km.")
            else:
                reasons.append("Geographic distance was omitted because coordinates are unavailable.")
            if candidate["beneficiary_raw"] is not None:
                shelter = candidate["shelter"] or {}
                reasons.append(f"Shelter serves {_as_int(shelter.get('occupants'))} residents.")
            if unfulfilled_qty > 0:
                reasons.append(f"Partial fulfilment: {unfulfilled_qty} units remain unfulfilled.")

            factors: list[ScoringFactorOut] = []
            raw_factor_values = {
                "urgency": candidate["urgency_raw"],
                "supply_shortage": candidate["shortage_raw"],
                "waiting_time": candidate["waiting_raw"] if candidate["waiting_raw"] is not None else 0.0,
                "beneficiary_impact": candidate["beneficiary_raw"] if candidate["beneficiary_raw"] is not None else 0.0,
                "geographic_feasibility": candidate["geo_raw"] if candidate["geo_raw"] is not None else 0.0,
            }
            for name in self.weights:
                available = name in candidate["factor_values"]
                raw = raw_factor_values[name]
                weight = candidate["effective_weights"].get(name, 0.0)
                factors.append(
                    ScoringFactorOut(
                        name=name,
                        raw_score=max(0.0, min(1.0, raw)),
                        weight=weight,
                        contribution=max(0.0, min(1.0, raw * weight)),
                        available=available,
                        note=(
                            "Included in the score."
                            if available
                            else "Omitted because the required data is unavailable."
                        ),
                    )
                )

            breakdown = ScoringBreakdownOut(
                priority_score=round(candidate["score"], 2),
                factors=factors,
                effective_weights={
                    key: round(value, 4) for key, value in candidate["effective_weights"].items()
                },
                omitted_factors=candidate["omitted"],
                normalization=(
                    "Weights were renormalized over the available factors: "
                    + ", ".join(candidate["factor_values"].keys())
                    + "."
                ),
            )

            recommendations.append(
                {
                    "recommendationId": new_id("REC"),
                    "requestId": str(request.get("requestId")),
                    "shelterId": str(request.get("shelterId")),
                    "shelterName": str(request.get("shelterName", "")),
                    "category": category,
                    "requestedQuantity": _as_int(request.get("quantity")),
                    "recommendedQuantity": recommended_qty,
                    "priorityScore": round(candidate["score"], 2),
                    "priorityCategory": _priority_category(candidate["score"]),
                    "availableInventory": total_available_by_category.get(category, 0),
                    "unfulfilledQuantity": unfulfilled_qty,
                    "inventoryCenter": center_name,
                    "inventoryCenterId": center_id,
                    "distanceKm": round(distance_km, 1),
                    "etaHours": eta_hours,
                    "urgency": str(request.get("urgency", "medium")).lower(),
                    "scoringBreakdown": breakdown,
                    "explanation": "",  # filled by the explanation provider
                    "reasons": reasons,
                    "warnings": warnings,
                    "missingInformation": missing,
                    "createdAt": utc_now_iso(),
                    "status": "pending",
                    "_candidate": candidate,
                }
            )

        return recommendations, skipped


@dataclass
class AllocationService:
    recommendations: RecommendationRepository | None = None
    requests: RequestRepository | None = None
    shelters: ShelterRepository | None = None
    inventory: InventoryRepository | None = None
    engine: AllocationEngine | None = None
    explanation_provider: Any | None = None
    notifications: NotificationService | None = None

    def __post_init__(self) -> None:
        self.recommendations = self.recommendations or RecommendationRepository()
        self.requests = self.requests or RequestRepository()
        self.shelters = self.shelters or ShelterRepository()
        self.inventory = self.inventory or InventoryRepository()
        self.engine = self.engine or AllocationEngine()
        self.explanation_provider = self.explanation_provider or LocalExplanationProvider()

    def _require_admin(self, identity: Any) -> None:
        if not getattr(identity, "is_admin", False):
            from common.errors import Forbidden

            raise Forbidden("Only administrators can manage allocation recommendations.")

    def generate(self, identity: Any) -> AllocationGenerateOut:
        self._require_admin(identity)

        requests, _ = self.requests.list(limit=500)
        shelters = self.shelters.list()
        inventory = self.inventory.list_all()

        raw_recommendations, skipped = self.engine.generate(requests, shelters, inventory)

        # Prevent duplicate recommendations for requests that already have a
        # pending recommendation.
        existing_pending = {
            item.get("requestId") for item in self.recommendations.list(status="pending", limit=500)[0]
        }

        persisted: list[AllocationRecommendationOut] = []
        skipped_requests = list(skipped)
        for item in raw_recommendations:
            if item["requestId"] in existing_pending:
                skipped_requests.append(item["requestId"])
                continue

            candidate = item.pop("_candidate", None)
            context = {
                "request": candidate["request"] if candidate else {},
                "shelter": candidate["shelter"] if candidate else {},
                "total_available": candidate["total_available"] if candidate else item["availableInventory"],
            }
            item["explanation"] = self.explanation_provider.explain(item, context)

            # Persist a clean copy without transient fields.
            stored_item = {key: value for key, value in item.items() if not key.startswith("_")}
            # Pydantic models are not JSON-serializable directly; store as dict.
            stored_item["scoringBreakdown"] = _breakdown_to_dict(item["scoringBreakdown"])
            self.recommendations.create(_serialize_for_storage(stored_item))

            persisted.append(_to_output(item))

        return AllocationGenerateOut(
            recommendations=persisted,
            generated_count=len(persisted),
            skipped_requests=sorted(set(skipped_requests)),
        )

    def list_recommendations(
        self, identity: Any, *, status: str | None = None, shelter_id: str | None = None
    ) -> list[AllocationRecommendationOut]:
        self._require_admin(identity)
        items, _ = self.recommendations.list(status=status, shelter_id=shelter_id, limit=500)
        return [_stored_to_output(item) for item in items]

    def get(self, identity: Any, recommendation_id: str) -> AllocationRecommendationOut:
        self._require_admin(identity)
        item = self.recommendations.get(recommendation_id)
        return _stored_to_output(item)

    def approve(
        self,
        identity: Any,
        recommendation_id: str,
        *,
        quantity: int | None = None,
    ) -> AllocationRecommendationOut:
        self._require_admin(identity)
        stored = self.recommendations.get(recommendation_id)
        if str(stored.get("status", "")).lower() != "pending":
            from common.errors import RecommendationNotPending

            raise RecommendationNotPending()

        recommended = _as_int(stored.get("recommendedQuantity"))
        approved_quantity = quantity if quantity is not None else recommended
        if approved_quantity < 1 or approved_quantity > recommended:
            from common.errors import ValidationFailed

            raise ValidationFailed("Approved quantity must be between 1 and the recommended quantity.")
        if approved_quantity > _as_int(stored.get("requestedQuantity")):
            from common.errors import ValidationFailed

            raise ValidationFailed("Approved quantity cannot exceed the request quantity.")

        center_id = str(stored.get("inventoryCenterId"))
        center_name = str(stored.get("inventoryCenter"))
        category = str(stored.get("category"))
        request_id = str(stored.get("requestId"))

        self.recommendations.approve_with_reservation(
            recommendation_id=recommendation_id,
            request_id=request_id,
            center_id=center_id,
            center_name=center_name,
            category=category,
            quantity=approved_quantity,
            updated_at=utc_now_iso(),
        )

        # Update the recommendation with the approved quantity.
        try:
            self.recommendations.table.update_item(
                Key={"recommendationId": recommendation_id},
                UpdateExpression="SET approvedQuantity = :quantity, updatedAt = :now",
                ExpressionAttributeValues={":quantity": approved_quantity, ":now": utc_now_iso()},
            )
        except Exception:  # noqa: BLE001
            pass

        updated = self.recommendations.get(recommendation_id)
        if self.notifications is not None:
            shelter_id = str(stored.get("shelterId"))
            self.notifications.emit(
                recipient_id=shelter_id,
                category="allocation",
                title="Allocation approved",
                message=f"Allocation {recommendation_id} approved for {approved_quantity} items.",
                related_type="allocation",
                related_id=recommendation_id,
                idempotency_key=f"allocation_approved:{recommendation_id}",
            )
            self.notifications.emit(
                recipient_id="admin",
                category="allocation",
                title="Allocation approved",
                message=f"Allocation {recommendation_id} approved.",
                related_type="allocation",
                related_id=recommendation_id,
                idempotency_key=f"allocation_approved_admin:{recommendation_id}",
            )
            self.notifications.record_activity(
                actor=identity,
                action="allocation_approved",
                entity_type="allocation",
                entity_id=recommendation_id,
                summary=f"Allocation {recommendation_id} approved.",
                shelter_id=shelter_id,
                to_status="approved",
                idempotency_key=f"activity:allocation_approved:{recommendation_id}",
            )
        return _stored_to_output(updated)

    def reject(
        self, identity: Any, recommendation_id: str, reason: str
    ) -> AllocationRecommendationOut:
        self._require_admin(identity)
        reason = (reason or "").strip()
        if not reason:
            from common.errors import ValidationFailed

            raise ValidationFailed("A rejection reason is required.")
        updated = self.recommendations.reject(recommendation_id, reason, utc_now_iso())
        shelter_id = None
        try:
            stored = self.recommendations.get(recommendation_id)
            shelter_id = str(stored.get("shelterId"))
        except Exception:  # noqa: BLE001
            shelter_id = None
        if self.notifications is not None:
            if shelter_id:
                self.notifications.emit(
                    recipient_id=shelter_id,
                    category="allocation",
                    title="Allocation rejected",
                    message=f"Allocation {recommendation_id} rejected: {reason}",
                    related_type="allocation",
                    related_id=recommendation_id,
                    idempotency_key=f"allocation_rejected:{recommendation_id}",
                )
            self.notifications.emit(
                recipient_id="admin",
                category="allocation",
                title="Allocation rejected",
                message=f"Allocation {recommendation_id} rejected.",
                related_type="allocation",
                related_id=recommendation_id,
                idempotency_key=f"allocation_rejected_admin:{recommendation_id}",
            )
            self.notifications.record_activity(
                actor=identity,
                action="allocation_rejected",
                entity_type="allocation",
                entity_id=recommendation_id,
                summary=f"Allocation {recommendation_id} rejected.",
                shelter_id=shelter_id,
                to_status="rejected",
                idempotency_key=f"activity:allocation_rejected:{recommendation_id}",
            )
        return _stored_to_output(updated)


def _to_output(item: dict[str, Any]) -> AllocationRecommendationOut:
    breakdown = item["scoringBreakdown"]
    if not isinstance(breakdown, ScoringBreakdownOut):
        breakdown = ScoringBreakdownOut.model_validate(breakdown)
    return AllocationRecommendationOut(
        id=str(item["recommendationId"]),
        request_id=str(item["requestId"]),
        shelter_id=str(item["shelterId"]),
        shelter_name=str(item["shelterName"]),
        category=item["category"],
        requested_quantity=_as_int(item["requestedQuantity"]),
        recommended_quantity=_as_int(item["recommendedQuantity"]),
        approved_quantity=_as_int(item["approvedQuantity"]) if item.get("approvedQuantity") is not None else None,
        priority_score=_as_float(item["priorityScore"]),
        priority_category=str(item["priorityCategory"]),
        available_inventory=_as_int(item["availableInventory"]),
        unfulfilled_quantity=_as_int(item["unfulfilledQuantity"]),
        inventory_center=str(item["inventoryCenter"]),
        inventory_center_id=str(item["inventoryCenterId"]),
        distance_km=_as_float(item["distanceKm"]),
        eta_hours=_as_float(item["etaHours"]),
        urgency=str(item["urgency"]).lower(),
        scoring_breakdown=breakdown,
        explanation=str(item.get("explanation", "")),
        reasons=list(item.get("reasons", [])),
        warnings=list(item.get("warnings", [])),
        missing_information=list(item.get("missingInformation", [])),
        created_at=str(item["createdAt"]),
        status=str(item["status"]).lower(),
    )


def _breakdown_to_dict(breakdown: Any) -> dict[str, Any]:
    if isinstance(breakdown, ScoringBreakdownOut):
        return breakdown.model_dump(by_alias=True)
    if hasattr(breakdown, "model_dump"):
        return breakdown.model_dump(by_alias=True)
    return dict(breakdown)


def _serialize_for_storage(item: dict[str, Any]) -> dict[str, Any]:
    result = dict(item)
    # Convert Pydantic enum values to plain strings.
    if hasattr(result.get("category"), "value"):
        result["category"] = result["category"].value
    if hasattr(result.get("urgency"), "value"):
        result["urgency"] = result["urgency"].value
    if hasattr(result.get("status"), "value"):
        result["status"] = result["status"].value
    # scoringBreakdown already dict.
    return result


def _stored_to_output(item: Mapping[str, Any]) -> AllocationRecommendationOut:
    breakdown_raw = item.get("scoringBreakdown", item.get("scoring_breakdown", {}))
    if isinstance(breakdown_raw, str):
        import json

        breakdown_raw = json.loads(breakdown_raw)
    breakdown = ScoringBreakdownOut.model_validate(breakdown_raw or {})
    return AllocationRecommendationOut(
        id=str(item.get("recommendationId", item.get("id", ""))),
        request_id=str(item.get("requestId", item.get("request_id", ""))),
        shelter_id=str(item.get("shelterId", item.get("shelter_id", ""))),
        shelter_name=str(item.get("shelterName", item.get("shelter_name", ""))),
        category=item.get("category", "blanket"),
        requested_quantity=_as_int(item.get("requestedQuantity", item.get("requested_quantity"))),
        recommended_quantity=_as_int(item.get("recommendedQuantity", item.get("recommended_quantity"))),
        approved_quantity=(
            _as_int(item.get("approvedQuantity", item.get("approved_quantity")))
            if item.get("approvedQuantity", item.get("approved_quantity")) is not None
            else None
        ),
        priority_score=_as_float(item.get("priorityScore", item.get("priority_score"))),
        priority_category=str(item.get("priorityCategory", item.get("priority_category", "low"))),
        available_inventory=_as_int(item.get("availableInventory", item.get("available_inventory"))),
        unfulfilled_quantity=_as_int(item.get("unfulfilledQuantity", item.get("unfulfilled_quantity"))),
        inventory_center=str(item.get("inventoryCenter", item.get("inventory_center", ""))),
        inventory_center_id=str(item.get("inventoryCenterId", item.get("inventory_center_id", ""))),
        distance_km=_as_float(item.get("distanceKm", item.get("distance_km"))),
        eta_hours=_as_float(item.get("etaHours", item.get("eta_hours"))),
        urgency=str(item.get("urgency", "medium")).lower(),
        scoring_breakdown=breakdown,
        explanation=str(item.get("explanation", "")),
        reasons=list(item.get("reasons", [])),
        warnings=list(item.get("warnings", [])),
        missing_information=list(item.get("missingInformation", item.get("missing_information", []))),
        created_at=str(item.get("createdAt", item.get("created_at", ""))),
        status=str(item.get("status", "pending")).lower(),
    )
