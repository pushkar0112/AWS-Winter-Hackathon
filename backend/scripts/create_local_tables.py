#!/usr/bin/env python3.12
"""Create the Blanket Run tables in DynamoDB Local."""

from __future__ import annotations

import os
import sys
from pathlib import Path

import boto3
from botocore.exceptions import ClientError

SRC = Path(__file__).resolve().parents[1] / "src"
sys.path.insert(0, str(SRC))

from common.config import get_settings

settings = get_settings()
endpoint = os.environ.get("DYNAMODB_ENDPOINT_URL", "http://127.0.0.1:8000")
client = boto3.client("dynamodb", region_name=settings.region, endpoint_url=endpoint)

TABLES = [
    {
        "TableName": settings.table_donations,
        "KeySchema": [{"AttributeName": "donationId", "KeyType": "HASH"}],
        "AttributeDefinitions": [
            {"AttributeName": "donationId", "AttributeType": "S"},
            {"AttributeName": "donorId", "AttributeType": "S"},
            {"AttributeName": "createdAt", "AttributeType": "S"},
        ],
        "GlobalSecondaryIndexes": [
            {
                "IndexName": "donorId-createdAt-index",
                "KeySchema": [
                    {"AttributeName": "donorId", "KeyType": "HASH"},
                    {"AttributeName": "createdAt", "KeyType": "RANGE"},
                ],
                "Projection": {"ProjectionType": "ALL"},
            }
        ],
        "BillingMode": "PAY_PER_REQUEST",
    },
    {
        "TableName": settings.table_shelters,
        "KeySchema": [{"AttributeName": "shelterId", "KeyType": "HASH"}],
        "AttributeDefinitions": [{"AttributeName": "shelterId", "AttributeType": "S"}],
        "BillingMode": "PAY_PER_REQUEST",
    },
    {
        "TableName": settings.table_collection_centers,
        "KeySchema": [{"AttributeName": "centerId", "KeyType": "HASH"}],
        "AttributeDefinitions": [{"AttributeName": "centerId", "AttributeType": "S"}],
        "BillingMode": "PAY_PER_REQUEST",
    },
    {
        "TableName": settings.table_requests,
        "KeySchema": [{"AttributeName": "requestId", "KeyType": "HASH"}],
        "AttributeDefinitions": [
            {"AttributeName": "requestId", "AttributeType": "S"},
            {"AttributeName": "shelterId", "AttributeType": "S"},
            {"AttributeName": "createdAt", "AttributeType": "S"},
        ],
        "GlobalSecondaryIndexes": [
            {
                "IndexName": "shelterId-createdAt-index",
                "KeySchema": [
                    {"AttributeName": "shelterId", "KeyType": "HASH"},
                    {"AttributeName": "createdAt", "KeyType": "RANGE"},
                ],
                "Projection": {"ProjectionType": "ALL"},
            }
        ],
        "BillingMode": "PAY_PER_REQUEST",
    },
    {
        "TableName": settings.table_inventory,
        "KeySchema": [
            {"AttributeName": "centerId", "KeyType": "HASH"},
            {"AttributeName": "category", "KeyType": "RANGE"},
        ],
        "AttributeDefinitions": [
            {"AttributeName": "centerId", "AttributeType": "S"},
            {"AttributeName": "category", "AttributeType": "S"},
        ],
        "BillingMode": "PAY_PER_REQUEST",
    },
    {
        "TableName": settings.table_tasks,
        "KeySchema": [{"AttributeName": "taskId", "KeyType": "HASH"}],
        "AttributeDefinitions": [{"AttributeName": "taskId", "AttributeType": "S"}],
        "BillingMode": "PAY_PER_REQUEST",
    },
    {
        "TableName": settings.table_deliveries,
        "KeySchema": [{"AttributeName": "deliveryId", "KeyType": "HASH"}],
        "AttributeDefinitions": [
            {"AttributeName": "deliveryId", "AttributeType": "S"},
            {"AttributeName": "shelterId", "AttributeType": "S"},
            {"AttributeName": "volunteerId", "AttributeType": "S"},
        ],
        "GlobalSecondaryIndexes": [
            {
                "IndexName": "shelterId-index",
                "KeySchema": [{"AttributeName": "shelterId", "KeyType": "HASH"}],
                "Projection": {"ProjectionType": "ALL"},
            },
            {
                "IndexName": "volunteerId-index",
                "KeySchema": [{"AttributeName": "volunteerId", "KeyType": "HASH"}],
                "Projection": {"ProjectionType": "ALL"},
            },
        ],
        "BillingMode": "PAY_PER_REQUEST",
    },
    {
        "TableName": settings.table_volunteers,
        "KeySchema": [{"AttributeName": "volunteerId", "KeyType": "HASH"}],
        "AttributeDefinitions": [{"AttributeName": "volunteerId", "AttributeType": "S"}],
        "BillingMode": "PAY_PER_REQUEST",
    },
    {
        "TableName": settings.table_allocations,
        "KeySchema": [{"AttributeName": "recommendationId", "KeyType": "HASH"}],
        "AttributeDefinitions": [{"AttributeName": "recommendationId", "AttributeType": "S"}],
        "BillingMode": "PAY_PER_REQUEST",
    },
    {
        "TableName": settings.table_notifications,
        "KeySchema": [{"AttributeName": "notificationId", "KeyType": "HASH"}],
        "AttributeDefinitions": [{"AttributeName": "notificationId", "AttributeType": "S"}],
        "BillingMode": "PAY_PER_REQUEST",
    },
    {
        "TableName": settings.table_activity,
        "KeySchema": [{"AttributeName": "activityId", "KeyType": "HASH"}],
        "AttributeDefinitions": [{"AttributeName": "activityId", "AttributeType": "S"}],
        "BillingMode": "PAY_PER_REQUEST",
    },
    {
        "TableName": settings.table_notification_preferences,
        "KeySchema": [{"AttributeName": "userId", "KeyType": "HASH"}],
        "AttributeDefinitions": [{"AttributeName": "userId", "AttributeType": "S"}],
        "BillingMode": "PAY_PER_REQUEST",
    },
]

for table in TABLES:
    try:
        client.create_table(**table)
        print("created", table["TableName"])
    except ClientError as error:
        if error.response["Error"]["Code"] == "ResourceInUseException":
            print("exists", table["TableName"])
        else:
            raise
print("done")
