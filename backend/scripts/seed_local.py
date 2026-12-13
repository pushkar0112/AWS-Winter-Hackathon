#!/usr/bin/env python3.12
"""Seed demo rows for local development.

Writes to the tables named by the TABLE_* environment variables. Point
DYNAMODB_ENDPOINT_URL at DynamoDB Local to avoid touching AWS:

    DYNAMODB_ENDPOINT_URL=http://127.0.0.1:8000 ./scripts/seed_local.py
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
    {
        "centerId": "center-1",
        "name": "North Depot",
        "city": "Boston",
        "address": "2 North Road, Boston",
        "hours": "Mon-Sat 09:00-17:00",
        "contact": "555-0111",
        "distanceKm": 2.5,
    },
    {
        "centerId": "center-2",
        "name": "Harbor Warehouse",
        "city": "Boston",
        "address": "18 Harbor Lane, Boston",
        "hours": "Mon-Fri 08:00-18:00",
        "contact": "555-0122",
        "distanceKm": 4.1,
    },
]

SHELTERS: list[dict[str, Any]] = [
    {
        "shelterId": "shelter-01",
        "name": "Cedar House",
        "city": "Boston",
        "address": "1 Cedar Street, Boston",
        "capacity": 80,
        "occupants": 60,
        "priority": "high",
        "contactName": "Ada Reed",
        "contactPhone": "555-0100",
        "itemsOnHand": 120,
        "openRequests": 1,
    },
    {
        "shelterId": "shelter-02",
        "name": "Maple Center",
        "city": "Cambridge",
        "address": "9 Maple Avenue, Cambridge",
        "capacity": 50,
        "occupants": 34,
        "priority": "medium",
        "contactName": "Owen Lane",
        "contactPhone": "555-0200",
        "itemsOnHand": 60,
        "openRequests": 0,
    },
]

TASKS: list[dict[str, Any]] = [
    {
        "taskId": "TSK-1",
        "title": "Deliver blankets to Cedar House",
        "category": "blanket",
        "quantity": 20,
        "pickupCenter": "North Depot",
        "pickupAddress": "2 North Road, Boston",
        "shelterId": "shelter-01",
        "shelterName": "Cedar House",
        "shelterAddress": "1 Cedar Street, Boston",
        "window": "09:00 - 12:00",
        "distanceKm": 3.4,
        "status": "available",
        "priority": "high",
    },
    {
        "taskId": "TSK-2",
        "title": "Deliver jackets to Maple Center",
        "category": "jacket",
        "quantity": 15,
        "pickupCenter": "Harbor Warehouse",
        "pickupAddress": "18 Harbor Lane, Boston",
        "shelterId": "shelter-02",
        "shelterName": "Maple Center",
        "shelterAddress": "9 Maple Avenue, Cambridge",
        "window": "13:00 - 16:00",
        "distanceKm": 6.2,
        "status": "available",
        "priority": "medium",
    },
]

VOLUNTEERS: list[dict[str, Any]] = [
    {
        "volunteerId": "volunteer-1",
        "name": "Sam Ortiz",
        "city": "Boston",
        "status": "active",
        "completedDeliveries": 12,
        "activeTasks": 0,
        "joinedAt": "2026-01-14",
    },
    {
        "volunteerId": "volunteer-2",
        "name": "Priya Shah",
        "city": "Cambridge",
        "status": "offline",
        "completedDeliveries": 7,
        "activeTasks": 0,
        "joinedAt": "2026-02-03",
    },
]


def inventory_rows() -> list[dict[str, Any]]:
    rows: list[dict[str, Any]] = []
    for center in CENTERS:
        for category, available in (("blanket", 120), ("jacket", 80), ("sweater", 45)):
            rows.append(
                {
                    "centerId": center["centerId"],
                    "center": center["name"],
                    "category": category,
                    "available": available,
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


if __name__ == "__main__":
    main()
