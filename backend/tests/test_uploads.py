"""Donation image upload rules.

Covers key scoping, file checks, confirmation, and cross-user access. S3 is
faked; no AWS call is made.
"""

from __future__ import annotations

from uuid import uuid4

import pytest

from common.auth import Identity
from common.config import get_settings
from common.errors import (
    Conflict,
    Forbidden,
    StorageNotConfigured,
    UploadNotFound,
    ValidationFailed,
)
from models.enums import Role
from models.schemas import UploadConfirmRequest, UploadFileInfo, UploadRequest
from services.uploads import MAX_PHOTOS, UploadService, storage_prefix
from tests.fakes import DONATION, FakeDonationRepository, FakeS3Repository

MB = 1024 * 1024


def identity(role: Role, user_id: str = "donor-1") -> Identity:
    return Identity(
        user_id=user_id,
        role=role,
        name="Test User",
        email=f"{user_id}@example.test",
    )


def build(extra_donations: list[dict] | None = None):
    items = [dict(DONATION), dict(DONATION, donationId="DON-2", donorId="donor-2")]
    items.extend(extra_donations or [])
    donations = FakeDonationRepository(items)
    # Mirror the configured expiry so presigned URLs match the service setting.
    storage = FakeS3Repository(expiry_seconds=get_settings().upload_expiry_seconds)
    return UploadService(donations=donations, storage=storage), donations, storage


def upload_request(donation_id: str = "DON-1", files: list[dict] | None = None) -> UploadRequest:
    data = files or [
        {"fileName": "blanket.jpg", "contentType": "image/jpeg", "size": 2048}
    ]
    return UploadRequest(
        donation_id=donation_id,
        files=[UploadFileInfo(**item) for item in data],
    )


def key_for(donation_id: str = "DON-1", donor_id: str = "donor-1", ext: str = "jpg") -> str:
    return f"{storage_prefix(donor_id, donation_id)}{uuid4().hex}.{ext}"


# -- presigned URLs ----------------------------------------------------------


def test_presigned_upload_targets_are_scoped_to_the_donation():
    service, _, storage = build()

    result = service.create_upload_targets(identity(Role.DONOR), upload_request())

    assert result.donation_id == "DON-1"
    target = result.uploads[0]
    assert target.key.startswith("donations/donor-1/DON-1/")
    assert target.key.endswith(".jpg")
    assert target.upload_url.startswith("https://images.test/donations/donor-1/DON-1/")
    assert "X-Amz-Expires=300" in target.upload_url
    assert target.expires_in == 300
    assert target.headers["Content-Type"] == "image/jpeg"
    assert target.headers["x-amz-server-side-encryption"] == "AES256"
    assert storage.put_requests == [(target.key, "image/jpeg")]


def test_upload_url_lifetime_is_short(monkeypatch: pytest.MonkeyPatch):
    monkeypatch.setenv("UPLOAD_EXPIRY_SECONDS", "60")
    get_settings.cache_clear()
    service, _, _ = build()

    result = service.create_upload_targets(identity(Role.DONOR), upload_request())

    assert result.uploads[0].expires_in == 60
    # The URL itself carries the same short expiry.
    assert "X-Amz-Expires=60" in result.uploads[0].upload_url


def test_each_file_gets_a_unique_key():
    service, _, _ = build()
    files = [
        {"fileName": "a.jpg", "contentType": "image/jpeg", "size": 100},
        {"fileName": "b.png", "contentType": "image/png", "size": 100},
        {"fileName": "c.webp", "contentType": "image/webp", "size": 100},
    ]

    result = service.create_upload_targets(identity(Role.DONOR), upload_request(files=files))

    keys = [target.key for target in result.uploads]
    assert len(set(keys)) == 3
    assert keys[1].endswith(".png")
    assert keys[2].endswith(".webp")


def test_storage_must_be_configured():
    donations = FakeDonationRepository()
    service = UploadService(donations=donations, storage=FakeS3Repository(bucket=""))

    with pytest.raises(StorageNotConfigured):
        service.create_upload_targets(identity(Role.DONOR), upload_request())


# -- authorization -----------------------------------------------------------


@pytest.mark.parametrize("role", [Role.SHELTER, Role.VOLUNTEER])
def test_only_donors_and_admins_can_request_uploads(role: Role):
    service, _, _ = build()

    with pytest.raises(Forbidden):
        service.create_upload_targets(identity(role, "user-9"), upload_request())


def test_donor_cannot_upload_to_another_donors_donation():
    service, _, _ = build()

    with pytest.raises(Forbidden):
        service.create_upload_targets(identity(Role.DONOR, "donor-2"), upload_request("DON-1"))


def test_admin_can_manage_images_for_any_donation():
    service, _, _ = build()

    result = service.create_upload_targets(identity(Role.ADMIN, "admin-1"), upload_request())

    # Keys always use the donation owner's namespace, not the admin's.
    assert result.uploads[0].key.startswith("donations/donor-1/DON-1/")


def test_cancelled_donation_cannot_take_photos():
    service, _, _ = build([dict(DONATION, donationId="DON-3", status="cancelled")])

    with pytest.raises(Conflict):
        service.create_upload_targets(identity(Role.DONOR), upload_request("DON-3"))


# -- file validation ---------------------------------------------------------


@pytest.mark.parametrize(
    "file",
    [
        {"fileName": "clip.gif", "contentType": "image/gif", "size": 100},
        {"fileName": "notes.pdf", "contentType": "application/pdf", "size": 100},
        {"fileName": "script.svg", "contentType": "image/svg+xml", "size": 100},
    ],
)
def test_invalid_file_types_are_rejected(file: dict):
    service, _, _ = build()

    with pytest.raises(ValidationFailed):
        service.create_upload_targets(identity(Role.DONOR), upload_request(files=[file]))


def test_file_name_must_match_the_content_type():
    service, _, storage = build()

    with pytest.raises(ValidationFailed):
        service.create_upload_targets(
            identity(Role.DONOR),
            upload_request(
                files=[{"fileName": "photo.png", "contentType": "image/jpeg", "size": 100}]
            ),
        )
    assert storage.put_requests == []


def test_oversized_file_is_rejected():
    service, _, _ = build()

    with pytest.raises(ValidationFailed) as error:
        service.create_upload_targets(
            identity(Role.DONOR),
            upload_request(
                files=[
                    {
                        "fileName": "big.jpg",
                        "contentType": "image/jpeg",
                        "size": 5 * MB + 1,
                    }
                ]
            ),
        )

    assert "5 MB" in error.value.message


def test_zero_size_file_is_rejected():
    from pydantic import ValidationError

    with pytest.raises(ValidationError):
        UploadRequest.model_validate(
            {
                "donationId": "DON-1",
                "files": [
                    {"fileName": "empty.jpg", "contentType": "image/jpeg", "size": 0}
                ],
            }
        )


def test_more_than_four_photos_is_rejected():
    service, _, _ = build()
    keys = [key_for() for _ in range(3)]
    donations = FakeDonationRepository([dict(DONATION, photoKeys=keys, photoCount=3)])
    service = UploadService(donations=donations, storage=FakeS3Repository())

    with pytest.raises(ValidationFailed):
        service.create_upload_targets(
            identity(Role.DONOR),
            upload_request(
                files=[
                    {"fileName": "a.jpg", "contentType": "image/jpeg", "size": 100},
                    {"fileName": "b.jpg", "contentType": "image/jpeg", "size": 100},
                ]
            ),
        )


# -- confirmation ------------------------------------------------------------


def test_confirm_upload_stores_keys_on_the_donation():
    service, _, storage = build()
    keys = [key_for(), key_for()]
    for key in keys:
        storage.put(key)

    updated = service.confirm_upload(
        identity(Role.DONOR), "DON-1", UploadConfirmRequest(keys=keys)
    )

    assert updated.photo_keys == keys
    assert updated.photo_count == 2


def test_confirm_upload_is_idempotent():
    service, _, storage = build()
    key = key_for()
    storage.put(key)

    service.confirm_upload(identity(Role.DONOR), "DON-1", UploadConfirmRequest(keys=[key]))
    updated = service.confirm_upload(
        identity(Role.DONOR), "DON-1", UploadConfirmRequest(keys=[key])
    )

    assert updated.photo_keys == [key]
    assert updated.photo_count == 1


def test_confirm_upload_rejects_a_missing_object():
    service, _, _ = build()

    with pytest.raises(UploadNotFound) as error:
        service.confirm_upload(
            identity(Role.DONOR), "DON-1", UploadConfirmRequest(keys=[key_for()])
        )

    assert error.value.status_code == 404
    assert error.value.code == "UPLOAD_NOT_FOUND"


def test_confirm_upload_rejects_a_key_from_another_donation():
    service, _, storage = build()
    foreign = key_for("DON-2", "donor-2")
    storage.put(foreign)

    with pytest.raises(Forbidden):
        service.confirm_upload(
            identity(Role.DONOR), "DON-1", UploadConfirmRequest(keys=[foreign])
        )


def test_confirm_upload_rejects_a_path_traversal_key():
    service, _, _ = build()

    with pytest.raises(Forbidden):
        service.confirm_upload(
            identity(Role.DONOR),
            "DON-1",
            UploadConfirmRequest(
                keys=["donations/donor-1/DON-1/../../../other-donor/secret.jpg"]
            ),
        )


def test_confirm_upload_rejects_a_non_image_object():
    service, _, storage = build()
    key = key_for()
    storage.put(key, content_type="text/html")

    with pytest.raises(ValidationFailed):
        service.confirm_upload(
            identity(Role.DONOR), "DON-1", UploadConfirmRequest(keys=[key])
        )


def test_confirm_upload_rejects_an_oversized_object():
    service, _, storage = build()
    key = key_for()
    storage.put(key, size=6 * MB)

    with pytest.raises(ValidationFailed):
        service.confirm_upload(
            identity(Role.DONOR), "DON-1", UploadConfirmRequest(keys=[key])
        )


def test_confirm_upload_rejects_a_type_that_does_not_match_the_key():
    service, _, storage = build()
    key = key_for(ext="png")
    # The key says PNG, but the stored object says JPEG.
    storage.put(key, content_type="image/jpeg")

    with pytest.raises(ValidationFailed):
        service.confirm_upload(
            identity(Role.DONOR), "DON-1", UploadConfirmRequest(keys=[key])
        )


def test_confirm_upload_rejects_an_unknown_extension():
    service, _, _ = build()

    with pytest.raises(Forbidden):
        service.confirm_upload(
            identity(Role.DONOR),
            "DON-1",
            UploadConfirmRequest(keys=[key_for(ext="gif")]),
        )


def test_confirm_upload_cannot_exceed_four_photos():
    service, _, storage = build()
    keys = [key_for() for _ in range(3)]
    donations = FakeDonationRepository([dict(DONATION, photoKeys=keys, photoCount=3)])
    storage = FakeS3Repository()
    service = UploadService(donations=donations, storage=storage)
    extra = [key_for(), key_for()]
    for key in extra:
        storage.put(key)

    with pytest.raises(ValidationFailed):
        service.confirm_upload(
            identity(Role.DONOR), "DON-1", UploadConfirmRequest(keys=extra)
        )


def test_confirm_upload_rejects_a_different_donor():
    service, _, storage = build()
    key = key_for()
    storage.put(key)

    with pytest.raises(Forbidden):
        service.confirm_upload(
            identity(Role.DONOR, "donor-2"), "DON-1", UploadConfirmRequest(keys=[key])
        )


# -- reading images ----------------------------------------------------------


def test_owner_gets_presigned_image_urls():
    service, donations, storage = build()
    key = key_for()
    storage.put(key)
    donations.update_photos("DON-1", "donor-1", [key], 1, "2026-12-13T10:00:00+00:00")

    result = service.images(identity(Role.DONOR), "DON-1")

    assert result.donation_id == "DON-1"
    assert [image.key for image in result.images] == [key]
    assert result.images[0].url is not None
    assert "X-Amz-Signature=read" in (result.images[0].url or "")
    assert result.missing == []


def test_another_donor_cannot_read_images():
    service, donations, storage = build()
    key = key_for()
    storage.put(key)
    donations.update_photos("DON-1", "donor-1", [key], 1, "2026-12-13T10:00:00+00:00")

    with pytest.raises(Forbidden):
        service.images(identity(Role.DONOR, "donor-2"), "DON-1")


def test_a_stored_key_outside_the_namespace_is_never_signed():
    service, donations, storage = build()
    valid = key_for()
    forged = f"donations/donor-1/DON-1/{'a' * 32}.jpg".replace("donor-1", "donor-2")
    storage.put(valid)
    donations.update_photos(
        "DON-1", "donor-1", [valid, forged], 2, "2026-12-13T10:00:00+00:00"
    )

    result = service.images(identity(Role.DONOR), "DON-1")

    assert [image.key for image in result.images] == [valid]
    assert result.missing == [forged]
    assert forged not in storage.get_requests


def test_missing_objects_are_listed_not_signed():
    service, donations, _ = build()
    key = key_for()
    donations.update_photos("DON-1", "donor-1", [key], 1, "2026-12-13T10:00:00+00:00")

    result = service.images(identity(Role.DONOR), "DON-1")

    assert result.images == []
    assert result.missing == [key]


def test_four_photos_is_the_maximum():
    assert MAX_PHOTOS == 4


def test_supported_image_list_is_small():
    from services.uploads import ALLOWED_CONTENT_TYPES

    assert set(ALLOWED_CONTENT_TYPES) == {"image/jpeg", "image/png", "image/webp"}
