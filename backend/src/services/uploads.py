"""Donation image upload rules.

Flow:

1. The donor creates a donation.
2. ``POST /donations/upload-url`` returns one short-lived presigned PUT per
   file. Keys live under ``donations/<donorId>/<donationId>/``.
3. The browser uploads each file straight to S3. The API never sees the bytes.
4. ``POST /donations/{id}/confirm-upload`` checks each object with a HEAD call
   and stores the keys on the donation.
5. ``GET /donations/{id}/images`` returns short-lived signed GET URLs.

Every step re-checks that the caller owns the donation.
"""

from __future__ import annotations

import re
from pathlib import PurePosixPath
from typing import Any
from uuid import uuid4

from common.auth import Identity
from common.clock import utc_now_iso
from common.config import get_settings
from common.errors import (
    Conflict,
    Forbidden,
    StorageNotConfigured,
    UploadNotFound,
    ValidationFailed,
)
from models.enums import Role
from models.schemas import (
    DonationImage,
    DonationImagesOut,
    DonationOut,
    UploadConfirmRequest,
    UploadRequest,
    UploadTarget,
    UploadUrlsOut,
)
from common.config import get_settings
from repositories.donations import DonationRepository
from repositories.local_storage import LocalStorageRepository
from repositories.storage import StorageRepository
from repositories.uploads import S3Repository
from services.mappers import to_donation

MAX_PHOTOS = 4

# Content type -> allowed file extensions.
ALLOWED_CONTENT_TYPES: dict[str, set[str]] = {
    "image/jpeg": {"jpg", "jpeg"},
    "image/png": {"png"},
    "image/webp": {"webp"},
}

KEY_PATTERN = re.compile(
    r"^donations/(?P<donor>[A-Za-z0-9_-]{1,64})/(?P<donation>[A-Za-z0-9_-]{1,64})/"
    r"(?P<name>[a-f0-9]{32})\.(?P<ext>jpg|jpeg|png|webp)$"
)


def storage_prefix(donor_id: str, donation_id: str) -> str:
    return f"donations/{donor_id}/{donation_id}/"


def _extension(file_name: str) -> str:
    suffix = PurePosixPath(file_name).suffix.lower().lstrip(".")
    return suffix


def _normalise_content_type(value: str) -> str:
    return value.split(";")[0].strip().lower()


def key_extension(key: str, donor_id: str, donation_id: str) -> str:
    """Return the extension of a key that belongs to this donation.

    The prefix check alone is not enough: the pattern also has to name the same
    donor and donation, so a crafted key cannot point at another namespace.
    """

    matched = KEY_PATTERN.fullmatch(key)
    if (
        not matched
        or matched.group("donor") != donor_id
        or matched.group("donation") != donation_id
    ):
        raise Forbidden("This image key does not belong to this donation.")
    return matched.group("ext")


def validate_file(file_name: str, content_type: str, size: int, index: int) -> tuple[str, str]:
    """Return ``(extension, content_type)`` or raise a validation error."""

    settings = get_settings()
    content_type = _normalise_content_type(content_type)
    extension = _extension(file_name)
    field = f"files[{index}]"

    if content_type not in ALLOWED_CONTENT_TYPES:
        raise ValidationFailed(
            "Upload JPG, PNG or WebP images only.",
            details=[{"field": f"{field}.contentType", "message": "Unsupported image type."}],
        )
    if extension not in ALLOWED_CONTENT_TYPES[content_type]:
        raise ValidationFailed(
            "The file name does not match the image type.",
            details=[{"field": f"{field}.fileName", "message": "Use .jpg, .png or .webp."}],
        )
    if size <= 0:
        raise ValidationFailed(
            "The image is empty.",
            details=[{"field": f"{field}.size", "message": "The file has no content."}],
        )
    if size > settings.max_upload_bytes:
        limit_mb = settings.max_upload_bytes // (1024 * 1024)
        raise ValidationFailed(
            f"Each image must be {limit_mb} MB or smaller.",
            details=[{"field": f"{field}.size", "message": "The file is too large."}],
        )

    return extension, content_type


class UploadService:
    def __init__(
        self,
        donations: DonationRepository | None = None,
        storage: S3Repository | None = None,
    ) -> None:
        self.donations = donations or DonationRepository()
        if storage is not None:
            self.storage = storage
        else:
            settings = get_settings()
            if settings.images_bucket:
                self.storage = S3Repository()
            else:
                self.storage = LocalStorageRepository()
        self.settings = get_settings()

    # -- helpers ---------------------------------------------------------

    def _require_storage(self) -> None:
        if not self.storage.bucket:
            raise StorageNotConfigured()

    def _owned_donation(self, identity: Identity, donation_id: str) -> dict[str, Any]:
        if identity.role not in (Role.DONOR, Role.ADMIN):
            raise Forbidden("Only donors can manage donation images.")
        item = self.donations.get(donation_id)
        if not identity.is_admin and item.get("donorId") != identity.user_id:
            raise Forbidden("You can only manage images for your own donations.")
        return item

    # -- use cases -------------------------------------------------------

    def create_upload_targets(self, identity: Identity, payload: UploadRequest) -> UploadUrlsOut:
        self._require_storage()
        item = self._owned_donation(identity, payload.donation_id)

        if item.get("status") == "cancelled":
            raise Conflict("A cancelled donation cannot take new photos.")

        existing = len(item.get("photoKeys") or [])
        if existing + len(payload.files) > MAX_PHOTOS:
            raise ValidationFailed(f"A donation can have at most {MAX_PHOTOS} photos.")

        donor_id = str(item["donorId"])
        prefix = storage_prefix(donor_id, payload.donation_id)

        uploads: list[UploadTarget] = []
        for index, file in enumerate(payload.files):
            extension, content_type = validate_file(
                file.file_name, file.content_type, file.size, index
            )
            key = f"{prefix}{uuid4().hex}.{extension}"
            uploads.append(
                UploadTarget(
                    key=key,
                    upload_url=self.storage.presign_put(key, content_type),
                    expires_in=self.settings.upload_expiry_seconds,
                    headers={
                        "Content-Type": content_type,
                        "x-amz-server-side-encryption": "AES256",
                    },
                )
            )

        return UploadUrlsOut(donation_id=payload.donation_id, uploads=uploads)

    def confirm_upload(
        self, identity: Identity, donation_id: str, payload: UploadConfirmRequest
    ) -> DonationOut:
        self._require_storage()
        item = self._owned_donation(identity, donation_id)

        donor_id = str(item["donorId"])
        prefix = storage_prefix(donor_id, donation_id)
        existing = [str(key) for key in (item.get("photoKeys") or [])]
        accepted: list[str] = []

        for key in payload.keys:
            if not key.startswith(prefix):
                raise Forbidden("This image key does not belong to this donation.")
            extension = key_extension(key, donor_id, donation_id)
            if key in existing or key in accepted:
                continue

            metadata = self.storage.head(key)
            if metadata is None:
                raise UploadNotFound("One or more images were not uploaded.")

            content_type = _normalise_content_type(
                str(metadata.get("ContentType", ""))
            )
            length = int(metadata.get("ContentLength", 0) or 0)
            if content_type not in ALLOWED_CONTENT_TYPES:
                raise ValidationFailed("The uploaded object is not a supported image.")
            if extension not in ALLOWED_CONTENT_TYPES[content_type]:
                raise ValidationFailed(
                    "The uploaded object does not match its file type."
                )
            if length <= 0 or length > self.settings.max_upload_bytes:
                raise ValidationFailed("The uploaded object has an invalid size.")

            accepted.append(key)

        if not accepted:
            return to_donation(item)

        combined = existing + accepted
        if len(combined) > MAX_PHOTOS:
            raise ValidationFailed(f"A donation can have at most {MAX_PHOTOS} photos.")

        updated = self.donations.update_photos(
            donation_id,
            donor_id,
            combined,
            len(combined),
            utc_now_iso(),
        )
        return to_donation(updated)

    def images(self, identity: Identity, donation_id: str) -> DonationImagesOut:
        self._require_storage()
        item = self._owned_donation(identity, donation_id)

        donor_id = str(item["donorId"])
        images: list[DonationImage] = []
        missing: list[str] = []
        for key in [str(value) for value in (item.get("photoKeys") or [])]:
            try:
                key_extension(key, donor_id, donation_id)
            except Forbidden:
                # A stored key that does not match the namespace is never signed.
                missing.append(key)
                continue
            if self.storage.head(key) is None:
                missing.append(key)
                continue
            images.append(DonationImage(key=key, url=self.storage.presign_get(key)))

        return DonationImagesOut(
            donation_id=donation_id, images=images, missing=missing
        )
