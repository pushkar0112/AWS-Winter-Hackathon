"""Repository tests with a mocked DynamoDB table.

These tests prove the conditional expressions exist, and that a failed
condition becomes the right API error instead of a raw AWS error.
"""

from __future__ import annotations

from unittest.mock import MagicMock

import pytest
from botocore.exceptions import ClientError

from common.config import get_settings
from common.errors import Conflict, InventoryShortfall, RequestNotPending, TaskAlreadyClaimed
from repositories.donations import DonationRepository
from repositories.inventory import InventoryRepository
from repositories.requests import RequestRepository
from repositories.tasks import TaskRepository
from repositories.uploads import S3Repository


def client_error(code: str, **extra) -> ClientError:
    payload = {"Error": {"Code": code, "Message": "mock"}, **extra}
    return ClientError(payload, "UpdateItem")


def test_donation_create_is_conditional():
    table = MagicMock()
    repository = DonationRepository(table=table)

    repository.create({"donationId": "DON-1"})

    _, kwargs = table.put_item.call_args
    assert kwargs["ConditionExpression"] == "attribute_not_exists(donationId)"


def test_task_claim_uses_status_and_claimed_by_conditions():
    table = MagicMock()
    table.update_item.return_value = {"Attributes": {"taskId": "TSK-1", "status": "claimed"}}
    repository = TaskRepository(table=table)

    repository.claim("TSK-1", "vol-1", "2026-12-13T10:00:00+00:00")

    _, kwargs = table.update_item.call_args
    condition = kwargs["ConditionExpression"]
    assert "#status = :available" in condition
    assert "attribute_not_exists(claimedBy)" in condition


def test_task_claim_conflict_maps_to_conflict_error():
    table = MagicMock()
    table.update_item.side_effect = client_error("ConditionalCheckFailedException")
    repository = TaskRepository(table=table)

    with pytest.raises(TaskAlreadyClaimed):
        repository.claim("TSK-1", "vol-1", "2026-12-13T10:00:00+00:00")


def test_reserve_requires_enough_available_stock():
    table = MagicMock()
    repository = InventoryRepository(table=table)

    table.update_item.side_effect = client_error("ConditionalCheckFailedException")
    with pytest.raises(InventoryShortfall):
        repository.reserve("center-1", "blanket", 10, "2026-12-13T10:00:00+00:00")

    _, kwargs = table.update_item.call_args
    assert "available >= :quantity" in kwargs["ConditionExpression"]


def test_transaction_stock_failure_maps_to_shortfall():
    table = MagicMock()
    table.meta.client.transact_write_items.side_effect = client_error(
        "TransactionCanceledException",
        CancellationReasons=[
            {"Code": "ConditionalCheckFailed"},
            {"Code": "ConditionalCheckFailed"},
        ],
    )
    repository = RequestRepository(table=table)

    with pytest.raises(InventoryShortfall):
        repository.approve_with_reservation(
            request_id="REQ-1",
            center_id="center-1",
            center_name="North Depot",
            category="blanket",
            quantity=10,
            updated_at="2026-12-13T10:00:00+00:00",
        )


def test_transaction_request_state_failure_maps_to_not_pending():
    table = MagicMock()
    table.meta.client.transact_write_items.side_effect = client_error(
        "TransactionCanceledException",
        CancellationReasons=[
            {"Code": "ConditionalCheckFailed"},
            {"Code": "None"},
        ],
    )
    repository = RequestRepository(table=table)

    with pytest.raises(RequestNotPending):
        repository.approve_with_reservation(
            request_id="REQ-1",
            center_id="center-1",
            center_name="North Depot",
            category="blanket",
            quantity=10,
            updated_at="2026-12-13T10:00:00+00:00",
        )


def test_transaction_without_reason_maps_to_conflict():
    table = MagicMock()
    table.meta.client.transact_write_items.side_effect = client_error(
        "TransactionCanceledException", CancellationReasons=[]
    )
    repository = RequestRepository(table=table)

    with pytest.raises(Conflict):
        repository.approve_with_reservation(
            request_id="REQ-1",
            center_id="center-1",
            center_name="North Depot",
            category="blanket",
            quantity=10,
            updated_at="2026-12-13T10:00:00+00:00",
        )


def test_presigned_put_locks_content_type_and_encryption(monkeypatch):
    monkeypatch.setenv("UPLOAD_EXPIRY_SECONDS", "120")
    get_settings.cache_clear()

    client = MagicMock()
    client.generate_presigned_url.return_value = "https://signed.example/put"
    repository = S3Repository(bucket="images-bucket", client=client)

    url = repository.presign_put("donations/donor-1/DON-1/abc.jpg", "image/jpeg")

    assert url == "https://signed.example/put"
    args, kwargs = client.generate_presigned_url.call_args
    assert args[0] == "put_object"
    assert kwargs["ExpiresIn"] == 120
    assert kwargs["Params"] == {
        "Bucket": "images-bucket",
        "Key": "donations/donor-1/DON-1/abc.jpg",
        "ContentType": "image/jpeg",
        "ServerSideEncryption": "AES256",
    }
    get_settings.cache_clear()


def test_presigned_get_is_short_lived():
    client = MagicMock()
    client.generate_presigned_url.return_value = "https://signed.example/get"
    repository = S3Repository(bucket="images-bucket", client=client)

    repository.presign_get("donations/donor-1/DON-1/abc.jpg")

    args, kwargs = client.generate_presigned_url.call_args
    assert args[0] == "get_object"
    assert kwargs["ExpiresIn"] <= 900
    assert kwargs["Params"]["Bucket"] == "images-bucket"


def test_head_returns_none_for_a_missing_object():
    client = MagicMock()
    client.head_object.side_effect = ClientError(
        {"Error": {"Code": "404", "Message": "Not Found"}}, "HeadObject"
    )
    repository = S3Repository(bucket="images-bucket", client=client)

    assert repository.head("donations/donor-1/DON-1/abc.jpg") is None


def test_head_propagates_other_errors():
    client = MagicMock()
    client.head_object.side_effect = ClientError(
        {"Error": {"Code": "403", "Message": "Forbidden"}}, "HeadObject"
    )
    repository = S3Repository(bucket="images-bucket", client=client)

    with pytest.raises(ClientError):
        repository.head("donations/donor-1/DON-1/abc.jpg")


def test_update_photos_checks_the_owner():
    table = MagicMock()
    table.update_item.return_value = {"Attributes": {"donationId": "DON-1", "photoCount": 1}}
    repository = DonationRepository(table=table)

    repository.update_photos(
        "DON-1", "donor-1", ["k"], 1, "2026-12-13T10:00:00+00:00"
    )

    _, kwargs = table.update_item.call_args
    assert "donorId = :donor" in kwargs["ConditionExpression"]
    assert kwargs["ExpressionAttributeValues"][":donor"] == "donor-1"


def test_missing_donation_returns_not_found():
    from common.errors import NotFound

    table = MagicMock()
    table.get_item.return_value = {}
    repository = DonationRepository(table=table)

    with pytest.raises(NotFound):
        repository.get("DON-404")
