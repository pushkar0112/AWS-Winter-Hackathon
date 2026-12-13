"""S3 image storage.

The bucket is private. This module only signs short-lived URLs and checks
object metadata; no object body passes through the API.
"""

from __future__ import annotations

from typing import Any

import boto3
from botocore.config import Config
from botocore.exceptions import ClientError

from common.config import get_settings

_MISSING_CODES = {"404", "NoSuchKey", "NotFound"}


class S3Repository:
    def __init__(self, bucket: str | None = None, client: Any | None = None) -> None:
        settings = get_settings()
        self.bucket = bucket if bucket is not None else settings.images_bucket
        self.expiry_seconds = settings.upload_expiry_seconds
        self.region = settings.region
        self._client = client

    @property
    def client(self) -> Any:
        if self._client is None:
            self._client = boto3.client(
                "s3",
                region_name=self.region,
                config=Config(signature_version="s3v4"),
            )
        return self._client

    def presign_put(self, key: str, content_type: str) -> str:
        """Sign a PUT for one object, with the content type locked in."""

        return self.client.generate_presigned_url(
            "put_object",
            Params={
                "Bucket": self.bucket,
                "Key": key,
                "ContentType": content_type,
                # The upload must be encrypted at rest, with a header the
                # client sends. A client that drops the header fails the PUT.
                "ServerSideEncryption": "AES256",
            },
            ExpiresIn=self.expiry_seconds,
        )

    def presign_get(self, key: str) -> str:
        return self.client.generate_presigned_url(
            "get_object",
            Params={"Bucket": self.bucket, "Key": key},
            ExpiresIn=self.expiry_seconds,
        )

    def head(self, key: str) -> dict[str, Any] | None:
        """Return object metadata, or None when the object does not exist."""

        try:
            return self.client.head_object(Bucket=self.bucket, Key=key)
        except ClientError as error:
            code = str(error.response.get("Error", {}).get("Code", ""))
            if code in _MISSING_CODES:
                return None
            raise
