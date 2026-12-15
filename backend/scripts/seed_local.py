#!/usr/bin/env python3.12
"""Seed demo rows for local development.

Writes to the tables named by the TABLE_* environment variables. Point
DYNAMODB_ENDPOINT_URL at DynamoDB Local to avoid touching AWS:

    DYNAMODB_ENDPOINT_URL=http://127.0.0.1:8001 ./scripts/seed_local.py
"""

from __future__ import annotations

import argparse
import os
import sys
from pathlib import Path
from decimal import Decimal
from typing import Any

import boto3

SRC = Path(__file__).resolve().parents[1] / "src"
sys.path.insert(0, str(SRC))

from common.config import get_settings  # noqa: E402

CENTERS: list[dict[str, Any]] = [
    {"centerId": "center-1", "name": "North Depot", "city": "Boston", "address": "2 North Road, Boston", "hours": "Mon-Sat 09:00-17:00", "contact": "555-0111", "distanceKm": 2.5, "latitude": 42.3601, "longitude": -71.0589},
    {"centerId": "center-2", "name": "Harbor Warehouse", "city": "Boston", "address": "18 Harbor Lane, Boston", "hours": "Mon-Fri 08:00-18:00", "contact": "555-0122", "distanceKm": 4.1, "latitude": 42.3501, "longitude": -71.0400},
    {"centerId": "center-3", "name": "Cambridge Depot", "city": "Cambridge", "address": "9 Maple Avenue, Cambridge", "hours": "Mon-Sat 09:00-17:00", "contact": "555-0133", "distanceKm": 3.2, "latitude": 42.3736, "longitude": -71.1097},
    {"centerId": "center-4", "name": "South Hub", "city": "Boston", "address": "45 South Street, Boston", "hours": "Tue-Sun 10:00-16:00", "contact": "555-0144", "distanceKm": 5.4, "latitude": 42.3000, "longitude": -71.0800},
]

SHELTERS: list[dict[str, Any]] = [
    {"shelterId": "shelter-01", "name": "Cedar House", "city": "Boston", "address": "1 Cedar Street, Boston", "capacity": 80, "occupants": 60, "priority": "high", "contactName": "Ada Reed", "contactPhone": "555-0100", "itemsOnHand": 120, "openRequests": 2, "latitude": 42.3400, "longitude": -71.0700},
    {"shelterId": "shelter-02", "name": "Maple Center", "city": "Cambridge", "address": "9 Maple Avenue, Cambridge", "capacity": 50, "occupants": 34, "priority": "medium", "contactName": "Owen Lane", "contactPhone": "555-0200", "itemsOnHand": 60, "openRequests": 1, "latitude": 42.3700, "longitude": -71.1000},
    {"shelterId": "shelter-03", "name": "River House", "city": "Boston", "address": "15 River Road, Boston", "capacity": 70, "occupants": 55, "priority": "critical", "contactName": "Lena Kowalski", "contactPhone": "555-0300", "itemsOnHand": 45, "openRequests": 2, "latitude": 42.3300, "longitude": -71.0600},
    {"shelterId": "shelter-04", "name": "South Shelter", "city": "Boston", "address": "8 South Lane, Boston", "capacity": 60, "occupants": 40, "priority": "medium", "contactName": "Owen Barrett", "contactPhone": "555-0400", "itemsOnHand": 55, "openRequests": 2, "latitude": 42.2900, "longitude": -71.0750},
    {"shelterId": "shelter-05", "name": "Harbor Shelter", "city": "Cambridge", "address": "22 Harbor Street, Cambridge", "capacity": 55, "occupants": 48, "priority": "low", "contactName": "Sofia Duarte", "contactPhone": "555-0500", "itemsOnHand": 30, "openRequests": 1, "latitude": 42.3800, "longitude": -71.1150},
]

REQUESTS: list[dict[str, Any]] = [
    {"requestId": "REQ-1", "shelterId": "shelter-01", "shelterName": "Cedar House", "category": "blanket", "quantity": 30, "urgency": "critical", "status": "pending", "createdAt": "2026-12-08", "neededBy": "2026-12-15", "notes": "Simulated urgent winter need.", "allocatedQuantity": 0, "createdAtTimestamp": "2026-12-08T00:00:00+00:00", "updatedAt": "2026-12-08T00:00:00+00:00"},
    {"requestId": "REQ-2", "shelterId": "shelter-03", "shelterName": "River House", "category": "blanket", "quantity": 25, "urgency": "high", "status": "pending", "createdAt": "2026-12-09", "neededBy": "2026-12-16", "notes": "Simulated family shelter need.", "allocatedQuantity": 0, "createdAtTimestamp": "2026-12-09T00:00:00+00:00", "updatedAt": "2026-12-09T00:00:00+00:00"},
    {"requestId": "REQ-3", "shelterId": "shelter-02", "shelterName": "Maple Center", "category": "jacket", "quantity": 20, "urgency": "medium", "status": "pending", "createdAt": "2026-12-07", "neededBy": "2026-12-18", "notes": "Simulated jacket request.", "allocatedQuantity": 0, "createdAtTimestamp": "2026-12-07T00:00:00+00:00", "updatedAt": "2026-12-07T00:00:00+00:00"},
    {"requestId": "REQ-4", "shelterId": "shelter-04", "shelterName": "South Shelter", "category": "jacket", "quantity": 15, "urgency": "high", "status": "pending", "createdAt": "2026-12-10", "neededBy": "2026-12-17", "notes": "Simulated high-urgency jackets.", "allocatedQuantity": 0, "createdAtTimestamp": "2026-12-10T00:00:00+00:00", "updatedAt": "2026-12-10T00:00:00+00:00"},
    {"requestId": "REQ-5", "shelterId": "shelter-05", "shelterName": "Harbor Shelter", "category": "sweater", "quantity": 18, "urgency": "medium", "status": "pending", "createdAt": "2026-12-06", "neededBy": "2026-12-19", "notes": "Simulated sweater request.", "allocatedQuantity": 0, "createdAtTimestamp": "2026-12-06T00:00:00+00:00", "updatedAt": "2026-12-06T00:00:00+00:00"},
    {"requestId": "REQ-6", "shelterId": "shelter-01", "shelterName": "Cedar House", "category": "sweater", "quantity": 12, "urgency": "low", "status": "pending", "createdAt": "2026-12-05", "neededBy": "2026-12-20", "notes": "Simulated low-priority sweater need.", "allocatedQuantity": 0, "createdAtTimestamp": "2026-12-05T00:00:00+00:00", "updatedAt": "2026-12-05T00:00:00+00:00"},
    {"requestId": "REQ-7", "shelterId": "shelter-03", "shelterName": "River House", "category": "blanket", "quantity": 10, "urgency": "critical", "status": "pending", "createdAt": "2026-12-11", "neededBy": "2026-12-14", "notes": "Simulated critical blanket need.", "allocatedQuantity": 0, "createdAtTimestamp": "2026-12-11T00:00:00+00:00", "updatedAt": "2026-12-11T00:00:00+00:00"},
    {"requestId": "REQ-8", "shelterId": "shelter-04", "shelterName": "South Shelter", "category": "blanket", "quantity": 8, "urgency": "low", "status": "pending", "createdAt": "2026-12-04", "neededBy": "2026-12-21", "notes": "Simulated low-priority blanket need.", "allocatedQuantity": 0, "createdAtTimestamp": "2026-12-04T00:00:00+00:00", "updatedAt": "2026-12-04T00:00:00+00:00"},
]

TASKS: list[dict[str, Any]] = [
    {"taskId": "TSK-1", "title": "Deliver blankets to Cedar House", "category": "blanket", "quantity": 20, "pickupCenter": "North Depot", "pickupAddress": "2 North Road, Boston", "shelterId": "shelter-01", "shelterName": "Cedar House", "shelterAddress": "1 Cedar Street, Boston", "window": "09:00 - 12:00", "distanceKm": 3.4, "status": "available", "priority": "high"},
    {"taskId": "TSK-2", "title": "Deliver jackets to Maple Center", "category": "jacket", "quantity": 15, "pickupCenter": "Harbor Warehouse", "pickupAddress": "18 Harbor Lane, Boston", "shelterId": "shelter-02", "shelterName": "Maple Center", "shelterAddress": "9 Maple Avenue, Cambridge", "window": "13:00 - 16:00", "distanceKm": 6.2, "status": "available", "priority": "medium"},
]

VOLUNTEERS: list[dict[str, Any]] = [
    {"volunteerId": "volunteer-1", "name": "Sam Ortiz", "city": "Boston", "status": "active", "completedDeliveries": 12, "activeTasks": 0, "joinedAt": "2026-01-14"},
    {"volunteerId": "volunteer-2", "name": "Priya Shah", "city": "Cambridge", "status": "active", "completedDeliveries": 7, "activeTasks": 1, "joinedAt": "2026-02-03"},
    {"volunteerId": "volunteer-3", "name": "Miguel Reyes", "city": "Boston", "status": "on_delivery", "completedDeliveries": 5, "activeTasks": 1, "joinedAt": "2026-03-10"},
    {"volunteerId": "volunteer-4", "name": "Aisha Khan", "city": "Cambridge", "status": "active", "completedDeliveries": 9, "activeTasks": 0, "joinedAt": "2026-04-02"},
    {"volunteerId": "volunteer-5", "name": "Tom Becker", "city": "Boston", "status": "offline", "completedDeliveries": 3, "activeTasks": 0, "joinedAt": "2026-05-01"},
]

DONATIONS: list[dict[str, Any]] = [
    {"donationId": f"DON-{i}", "donorId": f"donor-{((i-1) % 5) + 1}", "donorName": f"Donor {((i-1) % 5) + 1}", "category": ["blanket", "jacket", "sweater"][i % 3], "quantity": 5 + i, "condition": "new" if i % 2 == 0 else "gently_used", "status": "pending" if i % 3 else "verified", "collectionCenterId": f"center-{(i % 4) + 1}", "collectionCenter": ["North Depot", "Harbor Warehouse", "Cambridge Depot", "South Hub"][i % 4], "shelterName": None, "createdAt": "2026-12-01", "photoCount": 0, "photoKeys": [], "notes": "Simulated donation.", "receivedQuantity": 0, "verifiedQuantity": 5 + i if i % 3 == 0 else 0, "inventoryAdded": bool(i % 3 == 0), "createdAtTimestamp": "2026-12-01T00:00:00+00:00", "updatedAt": "2026-12-01T00:00:00+00:00"}
    for i in range(1, 11)
]

DELIVERIES: list[dict[str, Any]] = [
    {"deliveryId": "DLV-1", "reference": "BR-1001", "taskId": "TSK-1", "shelterId": "shelter-01", "shelterName": "Cedar House", "volunteerId": "volunteer-1", "volunteerName": "Sam Ortiz", "items": "20 blankets", "status": "delivered", "scheduledFor": "2026-12-09", "completedAt": "2026-12-09T14:30:00+00:00", "createdAt": "2026-12-09T08:00:00+00:00"},
    {"deliveryId": "DLV-2", "reference": "BR-1002", "taskId": "TSK-2", "shelterId": "shelter-02", "shelterName": "Maple Center", "volunteerId": "volunteer-2", "volunteerName": "Priya Shah", "items": "15 jackets", "status": "in_transit", "scheduledFor": "2026-12-10", "completedAt": None, "createdAt": "2026-12-10T08:00:00+00:00"},
]


def inventory_rows() -> list[dict[str, Any]]:
    available_by_center = {
        "center-1": {"blanket": 40, "jacket": 30, "sweater": 20},
        "center-2": {"blanket": 25, "jacket": 20, "sweater": 15},
        "center-3": {"blanket": 15, "jacket": 10, "sweater": 10},
        "center-4": {"blanket": 10, "jacket": 5, "sweater": 5},
    }
    rows: list[dict[str, Any]] = []
    for center in CENTERS:
        for category in ("blanket", "jacket", "sweater"):
            rows.append(
                {
                    "centerId": center["centerId"],
                    "center": center["name"],
                    "category": category,
                    "available": available_by_center[center["centerId"]][category],
                    "reserved": 0,
                    "distributed": 0,
                }
            )
    return rows


def _decimalise(value: Any) -> Any:
    if isinstance(value, float):
        return Decimal(str(value))
    if isinstance(value, dict):
        return {key: _decimalise(item) for key, item in value.items()}
    if isinstance(value, list):
        return [_decimalise(item) for item in value]
    return value


def write(table_name: str, items: list[dict[str, Any]], client: Any) -> None:
    for item in items:
        client.put_item(TableName=table_name, Item=_decimalise(item))
    print(f"{table_name}: {len(items)} row(s)")


def main() -> None:
    parser = argparse.ArgumentParser(description="Seed demo data.")
    parser.add_argument(
        "--endpoint",
        default=os.environ.get("DYNAMODB_ENDPOINT_URL"),
        help="DynamoDB endpoint URL. Defaults to DYNAMODB_ENDPOINT_URL.",
    )
    args = parser.parse_args()

    endpoint = args.endpoint or settings.dynamodb_endpoint_url

    settings = get_settings()
    client = boto3.resource(
        "dynamodb",
        region_name=settings.region,
        endpoint_url=args.endpoint or settings.dynamodb_endpoint_url,
    ).meta.client

    if not args.endpoint:
        print("No endpoint set: this writes to real DynamoDB in", settings.region)

    write(settings.table_collection_centers, CENTERS, client)
    write(settings.table_shelters, SHELTERS, client)
    write(settings.table_inventory, inventory_rows(), client)
    write(settings.table_tasks, TASKS, client)
    write(settings.table_volunteers, VOLUNTEERS, client)
    write(settings.table_requests, REQUESTS, client)
    write(settings.table_donations, DONATIONS, client)
    write(settings.table_deliveries, DELIVERIES, client)
    print("done")


if __name__ == "__main__":
    main()
