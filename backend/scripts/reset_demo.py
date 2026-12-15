#!/usr/bin/env python3.12
"""Reset local demo data to a deterministic state.

This script only operates on a local DynamoDB endpoint. It clears the demo
tables and reseeds them. It never touches production or AWS data.
"""

from __future__ import annotations

import argparse
import os
import subprocess
import sys
from pathlib import Path

import boto3

SRC = Path(__file__).resolve().parents[1] / "src"
sys.path.insert(0, str(SRC))

from common.config import get_settings  # noqa: E402

settings = get_settings()

TABLES = [
    settings.table_donations,
    settings.table_activity,
    settings.table_notifications,
    settings.table_notification_preferences,
    settings.table_deliveries,
    settings.table_requests,
    settings.table_tasks,
    settings.table_inventory,
    settings.table_shelters,
    settings.table_collection_centers,
    settings.table_volunteers,
    settings.table_allocations,
]


def main() -> None:
    parser = argparse.ArgumentParser(description="Reset local demo data.")
    parser.add_argument(
        "--endpoint",
        default=os.environ.get("DYNAMODB_ENDPOINT_URL", "http://127.0.0.1:8001"),
        help="DynamoDB endpoint URL. Must be local.",
    )
    args = parser.parse_args()

    endpoint = args.endpoint
    if "127.0.0.1" not in endpoint and "localhost" not in endpoint:
        raise SystemExit("Refusing to reset: endpoint is not local.")

    client = boto3.client("dynamodb", region_name=settings.region, endpoint_url=endpoint)

    for table_name in TABLES:
        try:
            desc = client.describe_table(TableName=table_name)
            key_attrs = [k["AttributeName"] for k in desc["Table"]["KeySchema"]]
            scanned = client.scan(TableName=table_name)
            items = scanned.get("Items", [])
            while "LastEvaluatedKey" in scanned:
                scanned = client.scan(TableName=table_name, ExclusiveStartKey=scanned["LastEvaluatedKey"])
                items.extend(scanned.get("Items", []))
            for item in items:
                key = {attr: item[attr] for attr in key_attrs}
                client.delete_item(TableName=table_name, Key=key)
            print(f"cleared {table_name}: {len(items)} row(s)")
        except Exception as error:  # noqa: BLE001
            print(f"skip {table_name}: {error}")

    seed = Path(__file__).with_name("seed_local.py")
    subprocess.run([sys.executable, str(seed), "--endpoint", endpoint], check=True)


if __name__ == "__main__":
    main()