"""Impact analytics and operational intelligence.

All metrics are derived from the persistent records owned by the repositories.
The service is role-scoped: an administrator sees organization-wide figures,
a donor sees only their own donations, a shelter sees its own requests and
received supplies, and a volunteer sees their own delivery statistics.
"""

from __future__ import annotations

from collections import defaultdict
from datetime import date, datetime, timedelta, timezone
from typing import Any, Mapping

from common.auth import Identity
from common.clock import utc_now, utc_now_iso
from common.errors import Forbidden, ValidationFailed
from models.enums import Role
from models.schemas import (
    AnalyticsRangeOut,
    AnalyticsReportOut,
    CategoryBreakdownOut,
    DeliveryPerformanceOut,
    GeoPointOut,
    InventoryBreakdownOut,
    ShelterRankingOut,
    TimeSeriesPointOut,
    UrgencyCountOut,
)
from repositories.deliveries import DeliveryRepository
from repositories.donations import DonationRepository
from repositories.inventory import InventoryRepository
from repositories.requests import RequestRepository
from repositories.shelters import ShelterRepository
from repositories.tasks import TaskRepository


PRESETS = {"today", "7d", "30d", "90d", "custom"}


def _parse_date(value: Any) -> date | None:
    if value is None:
        return None
    if isinstance(value, date):
        return value
    text = str(value).strip()
    if not text:
        return None
    try:
        return date.fromisoformat(text[:10])
    except ValueError:
        return None


def _as_int(value: Any, default: int = 0) -> int:
    if value is None or isinstance(value, bool):
        return default if value is None else int(value)
    try:
        return int(value)
    except (TypeError, ValueError):
        try:
            return int(float(value))
        except (TypeError, ValueError):
            return default


IST = timezone(timedelta(hours=5, minutes=30))


def _ist_today() -> date:
    return datetime.now(IST).date()


def _date_window(preset: str, start: str | None, end: str | None) -> tuple[date, date, str]:
    today = _ist_today()
    normalized = (preset or "30d").strip().lower()
    if normalized not in PRESETS:
        raise ValidationFailed("Analytics range preset is not supported.")
    if normalized == "today":
        return today, today, "today"
    if normalized == "7d":
        return today - timedelta(days=6), today, "7d"
    if normalized == "30d":
        return today - timedelta(days=29), today, "30d"
    if normalized == "90d":
        return today - timedelta(days=89), today, "90d"

    start_date = _parse_date(start)
    end_date = _parse_date(end)
    if start_date is None or end_date is None:
        raise ValidationFailed("Custom range requires start and end dates.")
    if start_date > end_date:
        raise ValidationFailed("The start date must be on or before the end date.")
    return start_date, end_date, "custom"


def _in_range(value: Any, start: date, end: date) -> bool:
    parsed = _parse_date(value)
    if parsed is None:
        return False
    return start <= parsed <= end


class AnalyticsService:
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

    def report(
        self,
        identity: Identity,
        *,
        preset: str = "30d",
        start: str | None = None,
        end: str | None = None,
    ) -> AnalyticsReportOut:
        start_date, end_date, normalized_preset = _date_window(preset, start, end)

        if identity.is_admin:
            return self._admin_report(identity, start_date, end_date, normalized_preset)
        if identity.role is Role.DONOR:
            return self._donor_report(identity, start_date, end_date, normalized_preset)
        if identity.role is Role.SHELTER:
            return self._shelter_report(identity, start_date, end_date, normalized_preset)
        if identity.role is Role.VOLUNTEER:
            return self._volunteer_report(identity, start_date, end_date, normalized_preset)
        raise Forbidden("This account has no analytics.")

    # -- shared helpers ----------------------------------------------------

    def _shelter_map(self) -> dict[str, dict[str, Any]]:
        return {str(item.get("shelterId")): item for item in self.shelters.list()}

    def _all_donations(self) -> list[dict[str, Any]]:
        items, _ = self.donations.list(limit=1000)
        return items

    def _all_requests(self) -> list[dict[str, Any]]:
        items, _ = self.requests.list(limit=1000)
        return items

    def _all_deliveries(self) -> list[dict[str, Any]]:
        items, _ = self.deliveries.list(limit=1000)
        return items

    def _all_inventory(self) -> list[dict[str, Any]]:
        return self.inventory.list_all()

    def _delivery_date(self, item: Mapping[str, Any]) -> Any:
        if str(item.get("status", "")).lower() == "delivered":
            return item.get("completedAt") or item.get("scheduledFor")
        return item.get("scheduledFor")

    def _category_totals(self, donations: list[dict[str, Any]]) -> list[CategoryBreakdownOut]:
        totals: dict[str, int] = defaultdict(int)
        for item in donations:
            if str(item.get("status", "")).lower() == "cancelled":
                continue
            totals[str(item.get("category", "blanket"))] += _as_int(item.get("quantity"))
        return [CategoryBreakdownOut(category=key, quantity=value) for key, value in sorted(totals.items())]

    def _urgency_distribution(self, requests: list[dict[str, Any]]) -> list[UrgencyCountOut]:
        counts: dict[str, int] = defaultdict(int)
        for item in requests:
            counts[str(item.get("urgency", "medium")).lower()] += 1
        order = {"critical": 0, "high": 1, "medium": 2, "low": 3}
        return [
            UrgencyCountOut(urgency=key, count=value)
            for key, value in sorted(counts.items(), key=lambda pair: order.get(pair[0], 9))
        ]

    def _request_status_counts(self, requests: list[dict[str, Any]]) -> dict[str, int]:
        counts = {"pending": 0, "approved": 0, "rejected": 0, "fulfilled": 0}
        for item in requests:
            status = str(item.get("status", "")).lower()
            if status in counts:
                counts[status] += 1
        return counts

    def _donations_over_time(
        self, donations: list[dict[str, Any]], start: date, end: date
    ) -> list[TimeSeriesPointOut]:
        by_day: dict[str, dict[str, int]] = {}
        cursor = start
        while cursor <= end:
            by_day[cursor.isoformat()] = {"donations": 0, "donation_quantity": 0, "deliveries": 0, "requests": 0}
            cursor += timedelta(days=1)

        for item in donations:
            if str(item.get("status", "")).lower() == "cancelled":
                continue
            day = _parse_date(item.get("createdAt"))
            if day is None or day not in by_day:
                continue
            by_day[day.isoformat()]["donations"] += 1
            by_day[day.isoformat()]["donation_quantity"] += _as_int(item.get("quantity"))

        return [
            TimeSeriesPointOut(
                date=day,
                donations=values["donations"],
                donation_quantity=values["donation_quantity"],
                deliveries=values["deliveries"],
                requests=values["requests"],
            )
            for day, values in sorted(by_day.items())
        ]

    def _inventory_breakdown(self) -> list[InventoryBreakdownOut]:
        rows = self._all_inventory()
        result: list[InventoryBreakdownOut] = []
        for row in rows:
            result.append(
                InventoryBreakdownOut(
                    center=str(row.get("center", row.get("centerId", ""))),
                    category=str(row.get("category", "blanket")),
                    available=_as_int(row.get("available")),
                    reserved=_as_int(row.get("reserved")),
                    distributed=_as_int(row.get("distributed")),
                )
            )
        return result

    def _inventory_totals(self) -> tuple[int, int, int]:
        available = 0
        reserved = 0
        distributed = 0
        for row in self._all_inventory():
            available += _as_int(row.get("available"))
            reserved += _as_int(row.get("reserved"))
            distributed += _as_int(row.get("distributed"))
        return available, reserved, distributed

    def _delivery_performance(self, deliveries: list[dict[str, Any]]) -> DeliveryPerformanceOut:
        total = len(deliveries)
        delivered = sum(1 for item in deliveries if str(item.get("status", "")).lower() == "delivered")
        delayed = sum(1 for item in deliveries if str(item.get("status", "")).lower() == "delayed")
        scheduled = sum(1 for item in deliveries if str(item.get("status", "")).lower() == "scheduled")
        in_transit = sum(1 for item in deliveries if str(item.get("status", "")).lower() == "in_transit")
        success_rate = round((delivered / total) * 100.0, 1) if total else 0.0

        completion_days: list[float] = []
        for item in deliveries:
            if str(item.get("status", "")).lower() != "delivered":
                continue
            completed = _parse_date(item.get("completedAt"))
            scheduled_date = _parse_date(item.get("scheduledFor"))
            if completed and scheduled_date:
                delta = (completed - scheduled_date).days
                if delta >= 0:
                    completion_days.append(float(delta))
        avg_completion = round(sum(completion_days) / len(completion_days), 1) if completion_days else 0.0

        return DeliveryPerformanceOut(
            total=total,
            delivered=delivered,
            delayed=delayed,
            scheduled=scheduled,
            in_transit=in_transit,
            success_rate=success_rate,
            average_completion_days=avg_completion,
        )

    def _valid_coords(self, lat: Any, lon: Any) -> tuple[float, float] | None:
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

    def _geo_points_shelters(self, shelter_values: dict[str, int]) -> list[GeoPointOut]:
        points: list[GeoPointOut] = []
        for shelter in self.shelters.list():
            coords = self._valid_coords(
                shelter.get("latitude", shelter.get("lat")),
                shelter.get("longitude", shelter.get("lon")),
            )
            if coords is None:
                continue
            lat_f, lon_f = coords
            shelter_id = str(shelter.get("shelterId"))
            points.append(
                GeoPointOut(
                    id=shelter_id,
                    name=str(shelter.get("name", shelter_id)),
                    kind="shelter",
                    latitude=lat_f,
                    longitude=lon_f,
                    value=shelter_values.get(shelter_id, 0),
                )
            )
        return points

    def _shelter_supported_ids(self, requests: list[dict[str, Any]], deliveries: list[dict[str, Any]]) -> set[str]:
        supported: set[str] = set()
        for item in requests:
            if str(item.get("status", "")).lower() == "fulfilled":
                supported.add(str(item.get("shelterId")))
        for item in deliveries:
            if str(item.get("status", "")).lower() == "delivered":
                supported.add(str(item.get("shelterId")))
        return supported

    # -- admin -------------------------------------------------------------

    def _admin_report(
        self, identity: Identity, start: date, end: date, preset: str
    ) -> AnalyticsReportOut:
        all_donations = self._all_donations()
        all_requests = self._all_requests()
        all_deliveries = self._all_deliveries()

        donations_in_range = [
            item for item in all_donations if _in_range(item.get("createdAt"), start, end)
        ]
        requests_in_range = [
            item for item in all_requests if _in_range(item.get("createdAt"), start, end)
        ]
        deliveries_in_range = [
            item for item in all_deliveries if _in_range(self._delivery_date(item), start, end)
        ]

        non_cancelled_donations = [
            item for item in donations_in_range if str(item.get("status", "")).lower() != "cancelled"
        ]
        total_donated_quantity = sum(_as_int(item.get("quantity")) for item in non_cancelled_donations)

        available, reserved, distributed = self._inventory_totals()

        request_status_counts = self._request_status_counts(requests_in_range)

        supported_ids = self._shelter_supported_ids(all_requests, all_deliveries)
        # Restrict supported shelters to those with activity in range.
        supported_in_range_ids = self._shelter_supported_ids(requests_in_range, deliveries_in_range)
        shelter_map = self._shelter_map()
        unique_shelters_supported = len(supported_in_range_ids)
        verified_beneficiaries = sum(
            _as_int(shelter_map.get(shelter_id, {}).get("occupants"))
            for shelter_id in supported_in_range_ids
        )

        completed_deliveries = sum(
            1 for item in deliveries_in_range if str(item.get("status", "")).lower() == "delivered"
        )

        # Average donation-to-delivery days using delivered donations matched by shelter.
        delivered_donations = [
            item for item in non_cancelled_donations if str(item.get("status", "")).lower() == "delivered"
        ]
        donation_to_delivery_days: list[float] = []
        for donation in delivered_donations:
            shelter_name = donation.get("shelterName")
            if not shelter_name:
                continue
            matching = [
                item
                for item in deliveries_in_range
                if str(item.get("status", "")).lower() == "delivered"
                and str(item.get("shelterName")) == str(shelter_name)
            ]
            if not matching:
                continue
            donation_date = _parse_date(donation.get("createdAt"))
            if donation_date is None:
                continue
            completed_dates = [_parse_date(item.get("completedAt")) for item in matching]
            completed_dates = [value for value in completed_dates if value is not None]
            if not completed_dates:
                continue
            earliest = min(completed_dates)
            delta = (earliest - donation_date).days
            if delta >= 0:
                donation_to_delivery_days.append(float(delta))
        avg_donation_to_delivery = (
            round(sum(donation_to_delivery_days) / len(donation_to_delivery_days), 1)
            if donation_to_delivery_days
            else 0.0
        )

        # Time series: add deliveries and requests counts to daily points.
        donations_over_time = self._donations_over_time(non_cancelled_donations, start, end)
        # overlay deliveries and requests counts
        delivery_counts: dict[str, int] = defaultdict(int)
        request_counts: dict[str, int] = defaultdict(int)
        for item in deliveries_in_range:
            day = _parse_date(self._delivery_date(item))
            if day is not None and start <= day <= end:
                delivery_counts[day.isoformat()] += 1
        for item in requests_in_range:
            day = _parse_date(item.get("createdAt"))
            if day is not None and start <= day <= end:
                request_counts[day.isoformat()] += 1
        for point in donations_over_time:
            point.deliveries = delivery_counts.get(point.date, 0)
            point.requests = request_counts.get(point.date, 0)

        # shelter rankings by fulfilled request quantity
        fulfilled_by_shelter: dict[str, int] = defaultdict(int)
        fulfilled_counts: dict[str, int] = defaultdict(int)
        for item in all_requests:
            if str(item.get("status", "")).lower() == "fulfilled":
                shelter_id = str(item.get("shelterId"))
                fulfilled_by_shelter[shelter_id] += _as_int(item.get("quantity"))
                fulfilled_counts[shelter_id] += 1
        rankings: list[ShelterRankingOut] = []
        for shelter_id, quantity in fulfilled_by_shelter.items():
            shelter = shelter_map.get(shelter_id, {})
            rankings.append(
                ShelterRankingOut(
                    shelter_id=shelter_id,
                    name=str(shelter.get("name", shelter_id)),
                    fulfilled_requests=fulfilled_counts[shelter_id],
                    delivered_quantity=quantity,
                )
            )
        rankings.sort(key=lambda item: item.delivered_quantity, reverse=True)
        rankings = rankings[:10]

        # geographic values: delivered quantity per shelter
        geo_values: dict[str, int] = defaultdict(int)
        for item in all_requests:
            if str(item.get("status", "")).lower() == "fulfilled":
                geo_values[str(item.get("shelterId"))] += _as_int(item.get("quantity"))
        geo_points = self._geo_points_shelters(geo_values)
        geo_available = len(geo_points) > 0

        metrics: dict[str, Any] = {
            "totalDonations": len(non_cancelled_donations),
            "totalDonatedQuantity": total_donated_quantity,
            "totalDistributedQuantity": distributed,
            "availableInventory": available,
            "reservedInventory": reserved,
            "totalRequests": len(requests_in_range),
            "pendingRequests": request_status_counts["pending"],
            "approvedRequests": request_status_counts["approved"],
            "rejectedRequests": request_status_counts["rejected"],
            "fulfilledRequests": request_status_counts["fulfilled"],
            "uniqueSheltersSupported": unique_shelters_supported,
            "completedDeliveries": completed_deliveries,
            "deliverySuccessRate": self._delivery_performance(deliveries_in_range).success_rate,
            "averageDonationToDeliveryDays": avg_donation_to_delivery,
            "verifiedBeneficiariesReached": verified_beneficiaries,
        }

        return AnalyticsReportOut(
            role="admin",
            generated_at=utc_now_iso(),
            range=AnalyticsRangeOut(preset=preset, start=start.isoformat(), end=end.isoformat()),
            metrics=metrics,
            donations_over_time=donations_over_time,
            donations_by_category=self._category_totals(non_cancelled_donations),
            request_status_counts=request_status_counts,
            inventory_breakdown=self._inventory_breakdown(),
            shelter_rankings=rankings,
            delivery_performance=self._delivery_performance(deliveries_in_range),
            urgency_distribution=self._urgency_distribution(requests_in_range),
            geographic=geo_points,
            geographic_available=geo_available,
        )

    # -- donor -------------------------------------------------------------

    def _donor_report(
        self, identity: Identity, start: date, end: date, preset: str
    ) -> AnalyticsReportOut:
        all_donations = self._all_donations()
        donor_donations = [item for item in all_donations if str(item.get("donorId")) == identity.user_id]
        donations_in_range = [
            item for item in donor_donations if _in_range(item.get("createdAt"), start, end)
        ]
        non_cancelled = [
            item for item in donations_in_range if str(item.get("status", "")).lower() != "cancelled"
        ]

        delivered_donations = [
            item for item in non_cancelled if str(item.get("status", "")).lower() == "delivered"
        ]
        in_progress = [
            item
            for item in non_cancelled
            if str(item.get("status", "")).lower() in ("pending", "collected", "in_transit")
        ]

        supported_shelters = {str(item.get("shelterName")) for item in delivered_donations if item.get("shelterName")}
        shelter_map = self._shelter_map()
        beneficiaries = 0
        for shelter in shelter_map.values():
            if str(shelter.get("name")) in supported_shelters:
                beneficiaries += _as_int(shelter.get("occupants"))

        metrics: dict[str, Any] = {
            "totalDonations": len(non_cancelled),
            "totalDonatedQuantity": sum(_as_int(item.get("quantity")) for item in non_cancelled),
            "deliveredDonations": len(delivered_donations),
            "deliveredQuantity": sum(_as_int(item.get("quantity")) for item in delivered_donations),
            "inProgressDonations": len(in_progress),
            "uniqueSheltersSupported": len(supported_shelters),
            "verifiedBeneficiariesReached": beneficiaries,
        }

        return AnalyticsReportOut(
            role="donor",
            generated_at=utc_now_iso(),
            range=AnalyticsRangeOut(preset=preset, start=start.isoformat(), end=end.isoformat()),
            metrics=metrics,
            donations_over_time=self._donations_over_time(non_cancelled, start, end),
            donations_by_category=self._category_totals(non_cancelled),
            request_status_counts={},
            inventory_breakdown=[],
            shelter_rankings=[],
            delivery_performance=DeliveryPerformanceOut(),
            urgency_distribution=[],
            geographic=[],
            geographic_available=False,
        )

    # -- shelter ------------------------------------------------------------

    def _shelter_report(
        self, identity: Identity, start: date, end: date, preset: str
    ) -> AnalyticsReportOut:
        shelter_id = identity.require_shelter()
        all_requests = self._all_requests()
        shelter_requests = [item for item in all_requests if str(item.get("shelterId")) == shelter_id]
        requests_in_range = [
            item for item in shelter_requests if _in_range(item.get("createdAt"), start, end)
        ]

        all_deliveries = self._all_deliveries()
        shelter_deliveries = [item for item in all_deliveries if str(item.get("shelterId")) == shelter_id]
        deliveries_in_range = [
            item for item in shelter_deliveries if _in_range(self._delivery_date(item), start, end)
        ]

        request_status_counts = self._request_status_counts(requests_in_range)
        fulfilled = [item for item in requests_in_range if str(item.get("status", "")).lower() == "fulfilled"]
        received_quantity = sum(_as_int(item.get("quantity")) for item in fulfilled)

        shelter = self.shelters.get(shelter_id)
        occupants = _as_int(shelter.get("occupants"))
        verified = occupants if fulfilled else 0

        metrics: dict[str, Any] = {
            "totalRequests": len(requests_in_range),
            "pendingRequests": request_status_counts["pending"],
            "approvedRequests": request_status_counts["approved"],
            "rejectedRequests": request_status_counts["rejected"],
            "fulfilledRequests": request_status_counts["fulfilled"],
            "requestedQuantity": sum(_as_int(item.get("quantity")) for item in requests_in_range),
            "receivedQuantity": received_quantity,
            "incomingDeliveries": sum(
                1 for item in deliveries_in_range if str(item.get("status", "")).lower() in ("scheduled", "in_transit")
            ),
            "completedDeliveries": sum(
                1 for item in deliveries_in_range if str(item.get("status", "")).lower() == "delivered"
            ),
            "verifiedBeneficiariesReached": verified,
        }

        # geographic: the shelter's own point if coordinates exist
        geo_points: list[GeoPointOut] = []
        geo_available = False
        coords = self._valid_coords(
            shelter.get("latitude", shelter.get("lat")),
            shelter.get("longitude", shelter.get("lon")),
        )
        if coords is not None:
            lat_f, lon_f = coords
            geo_points.append(
                GeoPointOut(
                    id=shelter_id,
                    name=str(shelter.get("name", shelter_id)),
                    kind="shelter",
                    latitude=lat_f,
                    longitude=lon_f,
                    value=received_quantity,
                )
            )
            geo_available = True

        return AnalyticsReportOut(
            role="shelter",
            generated_at=utc_now_iso(),
            range=AnalyticsRangeOut(preset=preset, start=start.isoformat(), end=end.isoformat()),
            metrics=metrics,
            donations_over_time=[],
            donations_by_category=[],
            request_status_counts=request_status_counts,
            inventory_breakdown=[],
            shelter_rankings=[],
            delivery_performance=self._delivery_performance(deliveries_in_range),
            urgency_distribution=self._urgency_distribution(requests_in_range),
            geographic=geo_points,
            geographic_available=geo_available,
        )

    # -- volunteer ----------------------------------------------------------

    def _volunteer_report(
        self, identity: Identity, start: date, end: date, preset: str
    ) -> AnalyticsReportOut:
        all_deliveries = self._all_deliveries()
        volunteer_deliveries = [
            item for item in all_deliveries if str(item.get("volunteerId")) == identity.user_id
        ]
        deliveries_in_range = [
            item for item in volunteer_deliveries if _in_range(self._delivery_date(item), start, end)
        ]

        tasks = self.tasks.list_for_volunteer(identity.user_id, limit=1000)
        delivered_tasks = [item for item in tasks if str(item.get("status", "")).lower() == "delivered"]
        delivered_tasks_in_range = [
            item for item in delivered_tasks if _in_range(item.get("updatedAt", item.get("createdAt")), start, end)
        ]

        def parse_quantity(items_text: Any) -> int:
            text = str(items_text or "").strip()
            if not text:
                return 0
            token = text.split()[0]
            try:
                return int(token)
            except ValueError:
                return 0

        items_delivered = sum(parse_quantity(item.get("items")) for item in deliveries_in_range if str(item.get("status", "")).lower() == "delivered")
        if items_delivered == 0:
            items_delivered = sum(_as_int(item.get("quantity")) for item in delivered_tasks_in_range)

        metrics: dict[str, Any] = {
            "totalDeliveries": len(deliveries_in_range),
            "completedDeliveries": sum(1 for item in deliveries_in_range if str(item.get("status", "")).lower() == "delivered"),
            "delayedDeliveries": sum(1 for item in deliveries_in_range if str(item.get("status", "")).lower() == "delayed"),
            "itemsDelivered": items_delivered,
            "deliverySuccessRate": self._delivery_performance(deliveries_in_range).success_rate,
        }

        # geographic: shelters served by this volunteer
        shelter_map = self._shelter_map()
        served_values: dict[str, int] = defaultdict(int)
        for item in deliveries_in_range:
            if str(item.get("status", "")).lower() == "delivered":
                served_values[str(item.get("shelterId"))] += parse_quantity(item.get("items"))
        geo_points = self._geo_points_shelters(served_values)
        geo_available = len(geo_points) > 0

        return AnalyticsReportOut(
            role="volunteer",
            generated_at=utc_now_iso(),
            range=AnalyticsRangeOut(preset=preset, start=start.isoformat(), end=end.isoformat()),
            metrics=metrics,
            donations_over_time=[],
            donations_by_category=[],
            request_status_counts={},
            inventory_breakdown=[],
            shelter_rankings=[],
            delivery_performance=self._delivery_performance(deliveries_in_range),
            urgency_distribution=[],
            geographic=geo_points,
            geographic_available=geo_available,
        )
